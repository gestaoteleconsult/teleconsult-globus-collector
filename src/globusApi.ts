import "dotenv/config"
import axios from "axios"

function required(key: string) {
  const value = process.env[key]?.trim()
  if (!value) throw new Error(`Variável obrigatória ausente: ${key}`)
  return value
}

const token = required("TOKEN")
const origem = {
  id_empresa: Number(required("ID_EMPRESA")),
  globus_ip: required("ORCL_HOST"),
  globus_port: Number(required("ORCL_PORT")),
  globus_sid: required("ORCL_SID"),
}
if (!Number.isSafeInteger(origem.id_empresa) || origem.id_empresa <= 0 ||
    !Number.isInteger(origem.globus_port) || origem.globus_port < 1 || origem.globus_port > 65535) {
  throw new Error("ID_EMPRESA ou ORCL_PORT inválido")
}

const api = axios.create({
  baseURL: process.env.API_BASE_URL?.trim() || "https://login.teleconsult.com.br/api",
  headers: { Authorization: `Bearer ${token}` },
})

// O erro Axios original inclui token, cabeçalhos e conteúdo do lote.
api.interceptors.response.use(response => response, (error: unknown) => {
  if (!axios.isAxiosError(error)) throw error
  const status = error.response?.status ?? error.code ?? "sem resposta"
  throw new Error(`Falha na API Globus (${status}) em ${error.config?.url}`)
})

type Rota = "carros" | "linhas" | "motoristas" | "viagens" | "abastecimento" | "abastecimento/velocimetro"

export function enviar(rota: Rota, data: unknown[]) {
  return api.post(`/inbound/globus/${rota}`, { ...origem, token, data })
}

export function obterConfig<T>() {
  return api.get<T[]>("/inbound/globus/config", { params: origem })
}
