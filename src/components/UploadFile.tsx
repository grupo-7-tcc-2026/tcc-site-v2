import { DragEvent, FormEvent, useEffect, useRef, useState } from "react";
import { Check, ImagePlus, Upload } from "lucide-react";
import { PhotoReportLocation, StatusAlagamentoResponse } from "../types";

const acceptedFileTypes = ["image/png", "image/jpeg", "image/webp"];

interface UploadFileProps {
  canCalculate: boolean;
  onCalculate: (
    location: PhotoReportLocation,
    locationNotice?: string,
    analysis?: StatusAlagamentoResponse,
    statusResult?: Record<string, unknown>,
  ) => void;
}

type JsonRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const readRecord = (record: JsonRecord, key: string) =>
  isRecord(record[key]) ? record[key] : undefined;

const readString = (record: JsonRecord, key: string) => {
  const value = record[key];
  return typeof value === "string" ? value : undefined;
};

const readNullableString = (value: unknown): string | null | undefined => {
  if (value === null) return null;
  return typeof value === "string" ? value : undefined;
};

const readNumber = (record: JsonRecord, key: string) => {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
};

const readBoolean = (record: JsonRecord, key: string) => {
  const value = record[key];
  return typeof value === "boolean" ? value : undefined;
};

const readProbabilities = (record: JsonRecord | undefined) => {
  if (!record) return undefined;
  const probabilities: Record<string, number> = {};
  Object.entries(record).forEach(([label, probability]) => {
    if (typeof probability === "number" && Number.isFinite(probability)) {
      probabilities[label] = probability;
    }
  });
  return Object.keys(probabilities).length ? probabilities : undefined;
};

const readHourlyForecast = (record: JsonRecord | undefined) => {
  const rawHours = record?.horarios;
  if (!Array.isArray(rawHours)) return undefined;

  const hours = rawHours.flatMap((item) => {
    if (!isRecord(item)) return [];
    const hour = readNumber(item, "hora");
    const probability = readNumber(item, "prob_alagamento");
    if (
      hour === undefined ||
      !Number.isInteger(hour) ||
      hour < 0 ||
      hour > 23 ||
      probability === undefined ||
      probability < 0 ||
      probability > 1
    ) {
      return [];
    }

    return [{
      hora: hour,
      prob_alagamento: probability,
      intensidade_chuva: readString(item, "intensidade_chuva"),
    }];
  });

  return hours.length ? hours : undefined;
};

type ImageAnalysis = NonNullable<StatusAlagamentoResponse["analise_imagem"]>;
type Box = { x1: number; y1: number; x2: number; y2: number };

const areaMetric =
  "Uniao das areas das caixas delimitadoras em relacao a area total da imagem.";

const unionAreaPercent = (boxes: Box[], width: number, height: number) => {
  const clipped = boxes
    .map((b) => ({
      x1: Math.max(0, b.x1),
      y1: Math.max(0, b.y1),
      x2: Math.min(width, b.x2),
      y2: Math.min(height, b.y2),
    }))
    .filter((b) => b.x2 > b.x1 && b.y2 > b.y1);
  const xs = [...new Set(clipped.flatMap((b) => [b.x1, b.x2]))].sort((a, b) => a - b);
  let area = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    const spans = clipped
      .filter((b) => b.x1 <= xs[i] && b.x2 >= xs[i + 1])
      .map((b) => [b.y1, b.y2] as const)
      .sort((a, b) => a[0] - b[0]);
    let covered = 0;
    let end = -Infinity;
    for (const [start, stop] of spans) {
      covered += Math.max(0, stop - Math.max(start, end));
      end = Math.max(end, stop);
    }
    area += covered * (xs[i + 1] - xs[i]);
  }
  return Math.round((area / (width * height)) * 10000) / 100;
};

// Aceita o formato atual e o antigo (caixa, imagem{largura,altura}, assertividade),
// ainda presente em relatórios salvos; campos descontinuados são descartados.
export const parseImageAnalysis = (raw: JsonRecord): ImageAnalysis => {
  const legacyImage = readRecord(raw, "imagem");
  const width = readNumber(raw, "largura_imagem") ?? (legacyImage && readNumber(legacyImage, "largura"));
  const height = readNumber(raw, "altura_imagem") ?? (legacyImage && readNumber(legacyImage, "altura"));

  const detections: NonNullable<ImageAnalysis["deteccoes"]> = [];
  if (Array.isArray(raw.deteccoes)) {
    raw.deteccoes.forEach((item) => {
      if (!isRecord(item)) return;
      const confidence = readNumber(item, "confianca");
      if (confidence === undefined) return;
      const box = readRecord(item, "coordenadas") ?? readRecord(item, "caixa");
      const x1 = box && readNumber(box, "x1");
      const y1 = box && readNumber(box, "y1");
      const x2 = box && readNumber(box, "x2");
      const y2 = box && readNumber(box, "y2");
      detections.push({
        classe: readString(item, "classe") ?? "lixo",
        confianca: confidence,
        coordenadas:
          x1 !== undefined && y1 !== undefined && x2 !== undefined && y2 !== undefined
            ? { x1, y1, x2, y2 }
            : undefined,
      });
    });
  }
  detections.sort((first, second) => second.confianca - first.confianca);

  const legacyAccuracy = readNumber(raw, "assertividade");
  let area = readNumber(raw, "percentual_area_ocupada_estimado");
  if (area === undefined && width && height) {
    const boxes = detections.flatMap((d) => (d.coordenadas ? [d.coordenadas] : []));
    if (boxes.length || detections.length === 0) area = unionAreaPercent(boxes, width, height);
  }

  return {
    ...(readBoolean(raw, "disponivel") === false ? { disponivel: false } : {}),
    erro: readString(raw, "erro"),
    imagem: readString(raw, "imagem"),
    largura_imagem: width,
    altura_imagem: height,
    quantidade_lixo: readNumber(raw, "quantidade_lixo"),
    confianca_media:
      readNumber(raw, "confianca_media") ??
      (legacyAccuracy === undefined ? undefined : Math.round(legacyAccuracy * 10000) / 100),
    percentual_area_ocupada_estimado: area,
    metrica_area: readString(raw, "metrica_area") ?? (area === undefined ? undefined : areaMetric),
    deteccoes: detections,
  };
};

export const parseStatusAlagamentoResponse = (
  value: unknown,
): StatusAlagamentoResponse | null => {
  if (!isRecord(value)) return null;

  const search = readRecord(value, "criterio_busca");
  const capacity = readRecord(value, "capacidade_escoamento_m3_s");
  const districtForecast = readRecord(value, "previsao_distrito");
  const imageAnalysis = readRecord(value, "analise_imagem");
  const drainsWithCapacity: NonNullable<
    StatusAlagamentoResponse["bueiros_menor_capacidade"]
  > = [];
  const rawDrains = value.bueiros;
  if (Array.isArray(rawDrains)) {
    rawDrains.forEach((item) => {
      if (!isRecord(item)) return;
      const id = readNumber(item, "id_bueiro");
      const via = readString(item, "via") ?? "Via não informada";
      const capacityValue = readNumber(item, "capacidade_escoamento_m3_s");
      if (id !== undefined && capacityValue !== undefined) {
        drainsWithCapacity.push({
          id_bueiro: id,
          via,
          capacidade_escoamento_m3_s: capacityValue,
        });
      }
    });
  }
  const lowestCapacityDrains = drainsWithCapacity
    .sort(
      (first, second) =>
        first.capacidade_escoamento_m3_s -
        second.capacidade_escoamento_m3_s,
    )
    .slice(0, 3);
  const hasLocationNotice = Object.prototype.hasOwnProperty.call(
    value,
    "aviso_localizacao",
  );
  if (typeof value.status !== "string" && !hasLocationNotice && !imageAnalysis) return null;

  return {
    data_hora_consulta: readString(value, "data_hora_consulta"),
    distrito: readString(value, "distrito"),
    previsao_distrito: districtForecast
      ? {
          data: readString(districtForecast, "data"),
          data_hora_captura: readString(
            districtForecast,
            "data_hora_captura",
          ),
          probabilidade_dia: readNumber(
            districtForecast,
            "probabilidade_dia",
          ),
          horarios: readHourlyForecast(districtForecast),
        }
      : undefined,
    criterio_busca: search
      ? {
          tipo: readString(search, "tipo"),
          rua: readString(search, "rua"),
          lat: readNumber(search, "lat"),
          long: readNumber(search, "long"),
          raio_m: readNumber(search, "raio_m"),
        }
      : undefined,
    chuva_ultimas_3h_mm: readNumber(value, "chuva_ultimas_3h_mm"),
    qtd_bueiros: readNumber(value, "qtd_bueiros"),
    capacidade_escoamento_m3_s: capacity
      ? {
          min: readNumber(capacity, "min"),
          media: readNumber(capacity, "media"),
          max: readNumber(capacity, "max"),
        }
      : undefined,
    bueiros_menor_capacidade: lowestCapacityDrains,
    status: readString(value, "status"),
    alagamento: readBoolean(value, "alagamento"),
    probabilidades: readProbabilities(readRecord(value, "probabilidades")),
    assertividade: readNumber(value, "assertividade"),
    acuracia_modelo:
      value.acuracia_modelo === null
        ? null
        : readNumber(value, "acuracia_modelo"),
    analise_imagem: imageAnalysis ? parseImageAnalysis(imageAnalysis) : undefined,
    aviso_localizacao: readString(value, "aviso_localizacao"),
    aviso_lixo: readNullableString(value.aviso_lixo),
  };
};

export const parseStatusResult = (payload: unknown) => {
  const analysis = parseStatusAlagamentoResponse(payload);
  if (!analysis || !isRecord(payload)) {
    throw new Error("O servidor não retornou dados de análise do alagamento.");
  }
  return { analysis, statusResult: payload };
};

export default function UploadFile({
  canCalculate,
  onCalculate,
}: UploadFileProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [street, setStreet] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitNotice, setSubmitNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const selectFile = (file: File | undefined) => {
    if (!file) return;
    if (!acceptedFileTypes.includes(file.type)) {
      setSubmitError("Selecione uma imagem PNG, JPG ou WEBP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSubmitError("Envie uma imagem de até 5 MB.");
      return;
    }

    setSelectedFile(file);
    setSubmitError("");
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    selectFile(event.dataTransfer.files[0]);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canCalculate) {
      setSubmitError("A previsão do distrito ainda não está disponível.");
      return;
    }
    if (!street.trim()) {
      setSubmitError("Informe a rua.");
      return;
    }

    const location: PhotoReportLocation = {
      imagem: selectedFile ?? undefined,
      rua: street.trim(),
    };
    setSubmitError("");
    setSubmitNotice("");
    setIsSubmitting(true);

    try {
      const { analysis, statusResult } = await handlePhotoForecast(location);
      const notice = analysis.aviso_localizacao;
      setSubmitNotice(notice ?? "");
      onCalculate(location, notice, analysis, statusResult);
    } catch (error) {
      console.error("Erro ao enviar foto para previsão:", error);
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Erro ao gerar relatório. Tente novamente mais tarde.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePhotoForecast = async (
    location: PhotoReportLocation,
  ): Promise<{ analysis: StatusAlagamentoResponse; statusResult: JsonRecord }> => {
    const endpoint = `${import.meta.env.VITE_APP_URL}/status-alagamento`;
    let response: Response;
    if (location.imagem) {
      const formData = new FormData();
      formData.append("imagem", location.imagem, location.imagem.name);
      formData.append("rua", location.rua);
      response = await fetch(endpoint, { method: "POST", body: formData });
    } else {
      const query = new URLSearchParams({ rua: location.rua });
      response = await fetch(`${endpoint}?${query}`, { method: "GET" });
    }
    if (!response.ok) {
      throw new Error("Erro ao gerar relatório. Tente novamente mais tarde.");
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error("O servidor retornou uma resposta inválida para o relatório.");
    }

    return parseStatusResult(payload);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="grid w-full grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(240px,1fr)]"
    >
      <div
        role="button"
        tabIndex={0}
        aria-label="Enviar uma foto"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          if (event.currentTarget === event.target) {
            setIsDragging(false);
          }
        }}
        onDrop={handleDrop}
        className={`group relative flex min-h-[420px] w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[15px] border transition-colors focus:outline-none focus:ring-2 focus:ring-white/40 ${
          isDragging
            ? "border-white/60 bg-white/[0.06]"
            : "border-white/20 bg-[#191919] hover:border-white/40 hover:bg-[#1d1d1d]"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".png,.jpg,.jpeg,.webp"
          className="hidden"
          onChange={(event) => selectFile(event.target.files?.[0])}
        />

        {previewUrl && (
          <>
            <img
              src={previewUrl}
              alt={`Prévia da imagem selecionada: ${selectedFile?.name}`}
              className="absolute inset-0 h-full w-full object-contain p-6"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
          </>
        )}

        <div
          className={`relative z-10 flex flex-col items-center ${
            selectedFile
              ? "mt-auto w-full bg-gradient-to-t from-black/70 to-transparent px-6 pb-5 pt-10"
              : ""
          }`}
        >
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-white/20 text-[#999] transition-colors group-hover:border-white/35 group-hover:text-white">
            {selectedFile ? (
              <Check size={28} strokeWidth={1.5} />
            ) : (
              <Upload size={28} strokeWidth={1.5} />
            )}
          </div>

          {selectedFile ? (
            <>
              <p className="max-w-[85%] truncate text-sm font-semibold text-white">
                {selectedFile.name}
              </p>
              <p className="mt-2 text-xs text-[#d0d0d0]">
                Clique para escolher outra foto
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-[#aaa] transition-colors group-hover:text-white">
                Clique ou arraste uma foto (opcional)
              </p>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-[#777]">
                <ImagePlus size={13} />
                PNG, JPG, WEBP
              </p>
            </>
          )}
        </div>
      </div>

      <div className="rounded-[15px] border border-white/20 bg-[#191919] p-6">
        <h2 className="text-base font-semibold text-white">Localização</h2>

        <div className="mt-6 space-y-5">
          <label className="block">
            <span className="mb-2 block text-[11px] uppercase tracking-[0.16em] text-[#888]">
              Rua
            </span>
            <input
              type="text"
              value={street}
              onChange={(event) => setStreet(event.target.value)}
              placeholder="Ex: Av. Paulista"
              className="h-11 w-full rounded-xl border border-white/20 bg-[#111] px-4 text-sm text-white placeholder:text-[#555] outline-none transition-colors focus:border-white/50"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={!canCalculate || isSubmitting}
          className="mt-8 h-12 w-full rounded-xl bg-white px-4 text-sm font-semibold text-black transition-colors hover:bg-[#e6b82e] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? "Enviando..." : "Calcular Previsão"}
        </button>
        {!canCalculate && (
          <p className="mt-3 text-center text-xs text-amber-300/80">
            Aguardando a previsão do distrito.
          </p>
        )}
        {submitError && (
          <p role="alert" className="mt-3 text-center text-xs text-red-300">
            {submitError}
          </p>
        )}
        {submitNotice && (
          <p role="status" className="mt-3 text-center text-xs text-amber-300">
            {submitNotice}
          </p>
        )}
      </div>
    </form>
  );
}
