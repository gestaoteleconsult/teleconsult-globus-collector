import "dotenv/config"
import { enviar, obterConfig } from "./globusApi.js"
import { format, subDays } from "date-fns"
import { CronJob } from 'cron';

import DbOracle from "./database/connectionManager.js"

export type IGlobusAbastecimentoConfig = {
  id: number
  globus_codigotanque: number
  created_at: Date
  updated_at: Date
}

interface IAbastecimentoRow {
  PREFIXOVEIC: string
  CODIGOVEIC: number
  DATA_HORA: string
  LT: number
  HODINICIALVELOC: number
  HODFINALVELOC: number
  KMPERCORRIDOVELOC: number
  KMACUMULADOVELOC: number
  KMLITROVEIC: number
}

interface IAbastecimentoInsert {
  prefixoveic: string | number
  codigoveic: number
  data_hora: string
  lt: number
  hodinicialveloc: number
  hodfinalveloc: number
  kmpercorridoveloc: number
  kmacumuladoveloc: number
  kmlitroveic: number
}

interface IAbastecimentoInsert2 {
  prefixoveic: string | number
  dt: string
  qtdeitemabastcarro: number
  km_abastecimento: number
  dt_cad: string
}

interface IAbastecimentoRow2 {
  PREFIXOVEIC: string
  DT: string
  QTDEITEMABASTCARRO: number
  KM_ABASTECIMENTO: number
  DT_CAD: string
  KMINICIALVEIC: number
}

const executar = async () => {
  try {
    const db = DbOracle.getConnection()

    const data = await db.raw(`
      select
        prefixoveic,
        BGM_VELOCIMETRO.CODIGOVEIC,
        TO_CHAR(DATAVELOC, 'YYYY-MM-DD') || ' ' || TO_CHAR(HORAVELOC, 'HH24:MI:SS') AS data_hora,
        KMLITROVEIC * KMPERCORRIDOVELOC lt,
        BGM_VELOCIMETRO.hodinicialveloc,
        BGM_VELOCIMETRO.hodfinalveloc, 
        BGM_VELOCIMETRO.kmpercorridoveloc, 
        BGM_VELOCIMETRO.kmacumuladoveloc, 
        KMLITROVEIC
      from 
        BGM_VELOCIMETRO 
      left join frt_cadveiculos
        on frt_cadveiculos.codigoveic=BGM_VELOCIMETRO.CODIGOVEIC
      where 
        BGM_VELOCIMETRO.DATAVELOC between to_date(:d1,'yyyy-mm-dd') and to_date(:d2,'yyyy-mm-dd')
      order by
        prefixoveic,
        data_hora  
      `, {
      // d1: "2026-01-01",
      // d2: "2026-09-24",
      d1: format(subDays(new Date(), 90), "yyyy-MM-dd"),
      d2: format(new Date(), "yyyy-MM-dd")
    })

    console.log(data.length > 0 ? data[0] : [])

    const insertList: IAbastecimentoInsert[] = data.map((row: IAbastecimentoRow): IAbastecimentoInsert => {
      let prefixo: string | number = row.PREFIXOVEIC
      // Verificar se prefixo tem letras
      if (/[a-zA-Z]/.test(prefixo)) {
        prefixo = prefixo
      } else {
        prefixo = Number.parseInt(prefixo, 10)
      }

      return {
        prefixoveic: prefixo,
        codigoveic: row.CODIGOVEIC,
        data_hora: row.DATA_HORA,
        lt: row.LT,
        hodinicialveloc: row.HODINICIALVELOC,
        hodfinalveloc: row.HODFINALVELOC,
        kmpercorridoveloc: row.KMPERCORRIDOVELOC,
        kmacumuladoveloc: row.KMACUMULADOVELOC,
        kmlitroveic: row.KMLITROVEIC
      }
    })

    if (insertList.length > 0) {
      await enviar("abastecimento/velocimetro", insertList)
    }
  } catch (error) {
    console.error("Erro ao executar a requisição:", error)
  }
}

const executarAbastecimento = async () => {
  try {
    const db = DbOracle.getConnection()

    const config = await obterConfig<IGlobusAbastecimentoConfig>()

    console.log(config.data)

    for await (const item of config.data) {
      const data = await db.raw(`
      select
        prefixoveic,
        to_char(DATAABASTCARRO,'yyyy-mm-dd') dt,
        QTDEITEMABASTCARRO,
        to_char(DATAHORAGRAVACAO,'yyyy-mm-dd hh24:mi:ss') dt_cad,
        kminicialveic
      from
        ABA_ITEMABASTCARRO 
      left join frt_cadveiculos
        on frt_cadveiculos.codigoveic = ABA_ITEMABASTCARRO.CODIGOVEIC
      where
        ABA_ITEMABASTCARRO.DATAABASTCARRO between to_date(:d1,'yyyy-mm-dd') and to_date(:d2,'yyyy-mm-dd')
        and CODIGOTANQUE = :codigotanque
      order by
        dt_cad,
        CODIGOTPFROTA,
        prefixoveic,
        dt
    `, {
        d1: format(subDays(new Date(), 90), "yyyy-MM-dd"),
        d2: format(new Date(), "yyyy-MM-dd"),
        // d1: "2026-01-01",
        // d2: "2026-09-24",
        codigotanque: item.globus_codigotanque
      })

      console.log(data.length > 0 ? data[0] : [])

      const insertList: IAbastecimentoInsert2[] = data.map((row: IAbastecimentoRow2): IAbastecimentoInsert2 => {
        let prefixo: string | number = row.PREFIXOVEIC
        // Verificar se prefixo tem letras
        if (/[a-zA-Z]/.test(prefixo)) {
          prefixo = prefixo
        } else {
          prefixo = Number.parseInt(prefixo, 10)
        }

        return {
          prefixoveic: prefixo,
          dt: row.DT,
          qtdeitemabastcarro: row.QTDEITEMABASTCARRO,
          km_abastecimento: row.KMINICIALVEIC,
          dt_cad: row.DT_CAD
        }
      })

      if (insertList.length > 0) {
        await enviar("abastecimento", insertList)
      }
    }
  } catch (error) {
    console.error("Erro ao executar o abastecimento:", error)
  }
}


executar()
executarAbastecimento()

const job = new CronJob(
  '0 0 3 * * *', // cronTime
  function () {
    executar()
    executarAbastecimento()
  }, // onTick
  null, // onComplete
  true, // start
  'America/Sao_Paulo' // timeZone
);