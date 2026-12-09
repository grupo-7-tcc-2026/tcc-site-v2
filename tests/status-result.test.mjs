import assert from "node:assert/strict";
import test from "node:test";
import { parseStatusResult } from "../src/components/UploadFile.tsx";
import { reportFilename } from "../src/reportFilename.ts";

test("preserves the complete API result for history, including nulls and all drains", () => {
  const result = {
    data_hora_consulta: "2026-12-09T19:25:41-03:00",
    criterio_busca: { tipo: "rua", rua: "Rua Jacarandá" },
    status: "Pré-alagamento",
    alagamento: false,
    probabilidades: { Alagamento: 0, "Pré-alagamento": 0.6 },
    acuracia_modelo: null,
    bueiros: [1, 2, 3, 4].map((id) => ({
      id_bueiro: id, via: null, capacidade_escoamento_m3_s: 0.5, distancia_m: 12,
    })),
    analise_imagem: {
      disponivel: true,
      deteccoes: [{ confianca: 0.75, caixa: { x1: 1, y1: 2, x2: 3, y2: 4 } }],
    },
    aviso_lixo: null,
  };
  const parsed = parseStatusResult(result);
  assert.deepEqual(parsed.statusResult, result);
  assert.equal(parsed.statusResult.bueiros.length, 4);
  assert.equal(parsed.analysis.probabilidades.Alagamento, 0);
});

test("preserves image analysis and the actual warning when location is unavailable", () => {
  const result = {
    status: null,
    aviso_localizacao: "Base de bueiros indisponível.",
    analise_imagem: { disponivel: false, erro: "Modelo de imagem indisponivel." },
  };
  const parsed = parseStatusResult(result);
  assert.deepEqual(parsed.statusResult, result);
  assert.equal(parsed.analysis.aviso_localizacao, result.aviso_localizacao);
  assert.equal(parsed.analysis.analise_imagem.erro, result.analise_imagem.erro);
});

test("rejects a response without analysis", () => {
  assert.throws(() => parseStatusResult({}), /não retornou dados/);
});

test("uses the street and consultation time, with a filename safe for Windows", () => {
  assert.equal(
    reportFilename("Rua Jacarandá / Centro", "2026-12-09T19:25:41.207505-03:00", "2026-12-10T01:00:00"),
    "Previsao_Rua_Jacaranda_Centro_20261209_192541",
  );
});

test("uses the saved date for old reports and handles missing location or date", () => {
  assert.equal(reportFilename("Rua Exemplo", undefined, "2026-12-10T01:02:03"), "Previsao_Rua_Exemplo_20261210_010203");
  assert.equal(reportFilename(" / ", "inválida", "inválida"), "Previsao_Localizacao_nao_informada_Data_nao_informada");
});
