import { test } from "node:test"
import assert from "node:assert/strict"
import axios from "axios"

test("todas as rotas enviam a origem do mesmo Oracle", async () => {
  Object.assign(process.env, {
    ID_EMPRESA: "7", ORCL_HOST: "192.0.2.1", ORCL_PORT: "1522",
    ORCL_SID: "TEST", TOKEN: "teste", API_BASE_URL: "http://localhost/api",
  })
  const origem = { id_empresa: 7, globus_ip: "192.0.2.1", globus_port: 1522, globus_sid: "TEST" }
  const rotas = ["carros", "linhas", "motoristas", "viagens", "abastecimento", "abastecimento/velocimetro"] as const
  const chamadas: string[] = []
  axios.defaults.adapter = async config => {
    chamadas.push(config.url!)
    assert.equal(config.headers.Authorization, "Bearer teste")
    if (config.method === "get") assert.deepEqual(config.params, origem)
    else assert.deepEqual(JSON.parse(config.data), { ...origem, token: "teste", data: [{}] })
    return { data: [], status: 200, statusText: "OK", headers: {}, config }
  }
  const { obterConfig, enviar } = await import("../src/globusApi.js")
  await obterConfig()
  for (const rota of rotas) await enviar(rota, [{}])
  assert.deepEqual(chamadas, ["config", ...rotas].map(r => "/inbound/globus/" + r))
})
