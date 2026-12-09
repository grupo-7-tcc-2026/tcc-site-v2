import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Clock3,
  Database,
  Download,
  Droplets,
  FileText,
  Gauge,
  History,
  MapPin,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  ClimatePrevisao,
  HorarioCritico,
  PhotoReportLocation,
  StatusAlagamentoResponse,
} from "../types";

interface PhotoReportModalProps {
  forecast: ClimatePrevisao;
  location: PhotoReportLocation;
  locationNotice?: string;
  statusAnalysis?: StatusAlagamentoResponse;
  demoNotice?: string;
  saving?: boolean;
  saveError?: string;
  onSave?: () => void;
  onHistory?: () => void;
  onNewReport?: () => void;
  onClose: () => void;
}

interface SavedPhotoReport {
  id: string;
  savedAt: string;
  photoName: string;
  street: string;
  forecast: ClimatePrevisao;
  statusAnalysis?: StatusAlagamentoResponse;
}

const historyStorageKey = "flood-photo-report-history";

const formatNumber = (value: number | undefined, maximumFractionDigits = 2) =>
  typeof value === "number" && Number.isFinite(value)
    ? new Intl.NumberFormat("pt-BR", { maximumFractionDigits }).format(value)
    : "Não informado";

const formatPercent = (value: number | undefined) =>
  typeof value === "number" && Number.isFinite(value)
    ? `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`
    : "Não informado";

const formatDateTime = (value: string | undefined) => {
  if (!value) return "data e hora não informadas";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("pt-BR");
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const isStatusAnalysis = (
  value: unknown,
): value is StatusAlagamentoResponse => {
  if (!isRecord(value)) return false;
  if (value.status !== undefined && typeof value.status !== "string") {
    return false;
  }
  if (value.alagamento !== undefined && typeof value.alagamento !== "boolean") {
    return false;
  }
  const probabilities = value.probabilidades;
  if (
    probabilities !== undefined &&
    (!isRecord(probabilities) ||
      !Object.values(probabilities).every(isFiniteNumber))
  ) {
    return false;
  }
  const districtForecast = value.previsao_distrito;
  if (districtForecast !== undefined) {
    if (!isRecord(districtForecast)) return false;
    const hours = districtForecast.horarios;
    if (
      hours !== undefined &&
      (!Array.isArray(hours) ||
        !hours.every(
          (item) =>
            isRecord(item) &&
            isFiniteNumber(item.hora) &&
            Number.isInteger(item.hora) &&
            item.hora >= 0 &&
            item.hora <= 23 &&
            isFiniteNumber(item.prob_alagamento) &&
            item.prob_alagamento >= 0 &&
            item.prob_alagamento <= 1,
        ))
    ) {
      return false;
    }
  }
  const drains = value.bueiros_menor_capacidade;
  if (
    drains !== undefined &&
    (!Array.isArray(drains) ||
      !drains.every(
        (drain) =>
          isRecord(drain) &&
          isFiniteNumber(drain.id_bueiro) &&
          typeof drain.via === "string" &&
          isFiniteNumber(drain.capacidade_escoamento_m3_s),
      ))
  ) {
    return false;
  }
  const imageAnalysis = value.analise_imagem;
  if (imageAnalysis !== undefined) {
    if (!isRecord(imageAnalysis)) return false;
    const detections = imageAnalysis.deteccoes;
    if (
      detections !== undefined &&
      (!Array.isArray(detections) ||
        !detections.every(
          (detection) => {
            if (!isRecord(detection) || !isFiniteNumber(detection.confianca)) {
              return false;
            }
            const box = detection.caixa;
            return (
              box === undefined ||
              (isRecord(box) &&
                isFiniteNumber(box.x1) &&
                isFiniteNumber(box.y1) &&
                isFiniteNumber(box.x2) &&
                isFiniteNumber(box.y2))
            );
          },
        ))
    ) {
      return false;
    }
  }
  return true;
};

const isSavedPhotoReport = (value: unknown): value is SavedPhotoReport => {
  if (!value || typeof value !== "object") return false;
  const report = value as Partial<SavedPhotoReport>;
  return (
    typeof report.id === "string" &&
    typeof report.savedAt === "string" &&
    typeof report.photoName === "string" &&
    typeof report.street === "string" &&
    typeof report.forecast === "object" &&
    report.forecast !== null &&
    typeof report.forecast.probabilidade_dia === "number" &&
    Array.isArray(report.forecast.horarios) &&
    (report.statusAnalysis === undefined ||
      isStatusAnalysis(report.statusAnalysis))
  );
};

const formatLocation = (report: SavedPhotoReport) =>
  [report.street, report.forecast.distrito]
    .filter(Boolean)
    .join(" • ");

function HourlyProbabilityChart({ hours }: { hours: HorarioCritico[] }) {
  const width = 900;
  const plotLeft = 68;
  const plotRight = 884;
  const plotTop = 24;
  const plotBottom = 232;
  const points = hours.map((item, index) => {
    const x =
      hours.length < 2
        ? (plotLeft + plotRight) / 2
        : plotLeft + (index / (hours.length - 1)) * (plotRight - plotLeft);
    const probability = Math.max(0, Math.min(1, item.prob_alagamento));
    const y = plotBottom - probability * (plotBottom - plotTop);
    return { x, y, hour: item.hora, probability };
  });
  const linePath = points
    .map(({ x, y }, index) => `${index === 0 ? "M" : "L"} ${x} ${y}`)
    .join(" ");
  const areaPath =
    points.length > 0
      ? `M ${points[0].x} ${plotBottom} ${points
          .map(({ x, y }) => `L ${x} ${y}`)
          .join(" ")} L ${points[points.length - 1].x} ${plotBottom} Z`
      : "";

  return (
    <section className="rounded-xl border border-white/10 bg-[#050506] p-4 sm:p-5">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300">
            <Clock3 size={20} />
          </span>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-300">
              Probabilidade por horário
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Variação do risco de inundação nas próximas horas
            </p>
          </div>
        </div>
        <span className="rounded-lg border border-white/10 px-3 py-2 font-mono text-[11px] text-sky-300">
          Previsão horária
        </span>
      </header>

      <div className="overflow-x-auto rounded-xl border border-white/[0.06]">
        <svg
          viewBox={`0 0 ${width} 270`}
          role="img"
          aria-label="Gráfico de probabilidade de alagamento por horário"
          className="block min-w-[720px] w-full"
        >
          <defs>
            <linearGradient id="hourly-probability-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#00c889" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#00c889" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((value) => {
            const y = plotBottom - value * (plotBottom - plotTop);
            return (
              <g key={value}>
                <line
                  x1={plotLeft}
                  x2={plotRight}
                  y1={y}
                  y2={y}
                  stroke="rgba(255,255,255,0.08)"
                  strokeDasharray="5 6"
                />
                <text
                  x={plotLeft - 12}
                  y={y + 4}
                  fill="#7d9bb8"
                  fontSize="12"
                  textAnchor="end"
                >
                  {Math.round(value * 100)}%
                </text>
              </g>
            );
          })}
          {areaPath && <path d={areaPath} fill="url(#hourly-probability-fill)" />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="#00c889"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {points.map(({ x, y, hour, probability }) => (
            <g key={`${hour}-${x}`}>
              <circle
                cx={x}
                cy={y}
                r="5"
                fill="#00c889"
                stroke="#06110e"
                strokeWidth="1.5"
              />
              <text
                x={x}
                y="256"
                fill="#7d9bb8"
                fontSize="12"
                textAnchor="middle"
              >
                {hour}h
              </text>
              <title>{`${hour}h: ${Math.round(probability * 100)}%`}</title>
            </g>
          ))}
        </svg>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {points.map(({ hour, probability }) => (
          <div
            key={hour}
            className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-black/20 px-3 py-3"
          >
            <span className="font-mono text-xs text-slate-400">
              {hour}:00
            </span>
            <strong className="flex items-center gap-2 font-mono text-xs text-white">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              {Math.round(probability * 100)}%
            </strong>
          </div>
        ))}
      </div>
    </section>
  );
}

interface StatusReportDetailsProps {
  analysis: StatusAlagamentoResponse;
  location: string;
  photoName: string;
  photoUrl: string | null;
  showPhoto: boolean;
}

export function StatusReportDetails({
  analysis,
  location,
  photoName,
  photoUrl,
  showPhoto,
}: StatusReportDetailsProps) {
  const status = analysis.status ?? "Classificação indisponível";
  const normalizedStatus = status.toLowerCase();
  const isPreFlood =
    normalizedStatus.includes("pré") || normalizedStatus.includes("pre");
  const isNoFlood =
    normalizedStatus.includes("não") || normalizedStatus.includes("nao");
  const isFlooding =
    analysis.alagamento === true ||
    (normalizedStatus.includes("alag") &&
      !isPreFlood &&
      !isNoFlood);
  const tone = !analysis.status
    ? "neutral"
    : isFlooding
      ? "danger"
      : isPreFlood
        ? "warning"
        : isNoFlood
          ? "safe"
          : "neutral";
  const toneClasses = {
    danger: "border-red-400/25 bg-red-500/[0.08] text-red-300",
    warning: "border-amber-400/25 bg-amber-500/[0.07] text-amber-300",
    safe: "border-emerald-400/25 bg-emerald-500/[0.06] text-emerald-300",
    neutral: "border-white/10 bg-white/[0.03] text-slate-300",
  };
  const probabilities = Object.entries(analysis.probabilidades ?? {})
    .filter(([, value]) => Number.isFinite(value))
    .sort(([, first], [, second]) => second - first);
  const probabilityColor: Record<string, string> = {
    alagamento: "bg-red-400",
    "pré-alagamento": "bg-amber-300",
    "não alagamento": "bg-emerald-400",
  };
  const imageAnalysis = analysis.analise_imagem;
  const metrics = imageAnalysis?.metricas_modelo;
  const [photoDimensions, setPhotoDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const overlayWidth =
    imageAnalysis?.imagem?.largura || photoDimensions?.width || 0;
  const overlayHeight =
    imageAnalysis?.imagem?.altura || photoDimensions?.height || 0;
  const boxDetections =
    imageAnalysis?.deteccoes?.filter((detection) => detection.caixa) ?? [];
  const capacityStats: Array<[string, number | undefined]> = [
    ["Mínima", analysis.capacidade_escoamento_m3_s?.min],
    ["Média", analysis.capacidade_escoamento_m3_s?.media],
    ["Máxima", analysis.capacidade_escoamento_m3_s?.max],
  ];
  const imageStats: Array<[string, number | undefined]> = [
    ["Precisão", metrics?.precisao],
    ["Recall", metrics?.recall],
    ["mAP50", metrics?.mAP50],
    ["mAP50–95", metrics?.mAP50_95],
  ];
  const hourlyForecast = analysis.previsao_distrito?.horarios ?? [];

  return (
    <div className="space-y-5">
      <section className={`rounded-xl border p-5 ${toneClasses[tone]}`}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            {isFlooding ? (
              <AlertTriangle className="mt-1 shrink-0" size={20} />
            ) : isPreFlood ? (
              <Activity className="mt-1 shrink-0" size={20} />
            ) : (
              <ShieldCheck className="mt-1 shrink-0" size={20} />
            )}
            <div>
              <p className="text-[10px] uppercase tracking-[0.17em] text-slate-400">
                Classificação do endpoint
              </p>
              <h3 className="mt-1 text-2xl font-light text-white">{status}</h3>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
                {isFlooding
                  ? "O serviço identificou alagamento para a consulta deste local."
                  : isPreFlood
                    ? "O serviço aponta condição de pré-alagamento; isso não equivale à confirmação de um alagamento ativo."
                    : isNoFlood
                      ? "O serviço não classificou este local como alagado nesta consulta."
                      : "A API retornou um status sem descrição padronizada para esta tela."}
              </p>
            </div>
          </div>
          <div className="shrink-0 rounded-lg border border-white/10 bg-black/20 px-4 py-3 sm:text-right">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">
              Alagamento identificado
            </p>
            <p className="mt-1 text-sm font-semibold text-white">
              {analysis.alagamento === undefined
                ? "Não informado"
                : analysis.alagamento
                  ? "Sim"
                  : "Não"}
            </p>
          </div>
        </div>
        <p className="mt-4 border-t border-white/10 pt-3 text-xs text-slate-400">
          Consulta: {formatDateTime(analysis.data_hora_consulta)}
        </p>
        {analysis.aviso_localizacao && (
          <p
            role="status"
            className="mt-3 rounded-lg border border-amber-400/20 bg-amber-500/10 p-3 text-sm text-amber-200"
          >
            {typeof analysis.aviso_localizacao === "string"
              ? analysis.aviso_localizacao
              : "A localização não foi encontrada em nossa base de dados disponível."}
          </p>
        )}
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#050506] p-4">
          <div className="flex items-center gap-2 text-sky-300">
            <Droplets size={16} />
            <p className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
              Chuva em 3 horas
            </p>
          </div>
          <p className="mt-3 text-2xl font-light text-white">
            {formatNumber(analysis.chuva_ultimas_3h_mm)}{" "}
            <span className="text-sm text-slate-400">mm</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Precipitação acumulada informada pela API
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#050506] p-4">
          <div className="flex items-center gap-2 text-amber-300">
            <Database size={16} />
            <p className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
              Bueiros na busca
            </p>
          </div>
          <p className="mt-3 text-2xl font-light text-white">
            {formatNumber(analysis.qtd_bueiros, 0)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Registros associados ao trecho consultado
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#050506] p-4">
          <div className="flex items-center gap-2 text-emerald-300">
            <Gauge size={16} />
            <p className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
              Escoamento médio
            </p>
          </div>
          <p className="mt-3 text-2xl font-light text-white">
            {formatNumber(analysis.capacidade_escoamento_m3_s?.media)}{" "}
            <span className="text-sm text-slate-400">m³/s</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Capacidade cadastrada no conjunto de bueiros
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#050506] p-4">
          <div className="flex items-center gap-2 text-violet-300">
            <Activity size={16} />
            <p className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
              Assertividade
            </p>
          </div>
          <p className="mt-3 text-2xl font-light text-white">
            {formatPercent(analysis.assertividade)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Valor reportado pelo classificador
          </p>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4">
          <section className="overflow-hidden rounded-xl border border-white/10 bg-[#050506] p-4">
            <div className="flex items-start gap-3">
              <MapPin size={16} className="mt-0.5 shrink-0 text-amber-300" />
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">
                  Local monitorado
                </p>
                <p className="mt-1 truncate text-sm text-white" title={location}>
                  {location || "Localização não informada"}
                </p>
                {analysis.criterio_busca?.tipo && (
                  <span className="mt-2 inline-flex rounded-full border border-white/10 px-2.5 py-1 text-[10px] uppercase tracking-wider text-slate-400">
                    Busca por {analysis.criterio_busca.tipo}
                  </span>
                )}
              </div>
            </div>
            <p className="mt-3 truncate text-xs text-slate-500" title={photoName}>
              {photoName}
            </p>
            {showPhoto && photoUrl ? (
              <div className="relative mx-auto mt-4 w-full max-w-[620px] overflow-hidden rounded-lg border border-white/10 bg-black">
                <img
                  id="photo-report-image"
                  src={photoUrl}
                  alt={`Imagem analisada: ${photoName}`}
                  onLoad={(event) => {
                    setPhotoDimensions({
                      width: event.currentTarget.naturalWidth,
                      height: event.currentTarget.naturalHeight,
                    });
                  }}
                  className="block h-auto w-full"
                />
                {boxDetections.length > 0 && overlayWidth > 0 && overlayHeight > 0 && (
                  <svg
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    viewBox={`0 0 ${overlayWidth} ${overlayHeight}`}
                    preserveAspectRatio="none"
                    role="img"
                    aria-label={`Contornos de ${boxDetections.length} objetos reconhecidos na imagem`}
                  >
                    {imageAnalysis?.deteccoes?.map((detection, index) => {
                      const box = detection.caixa;
                      if (!box) return null;
                      const x1 = Math.max(0, Math.min(overlayWidth, box.x1));
                      const y1 = Math.max(0, Math.min(overlayHeight, box.y1));
                      const x2 = Math.max(0, Math.min(overlayWidth, box.x2));
                      const y2 = Math.max(0, Math.min(overlayHeight, box.y2));
                      if (x2 <= x1 || y2 <= y1) return null;
                      return (
                        <rect
                          key={`${index}-${box.x1}-${box.y1}`}
                          x={x1}
                          y={y1}
                          width={x2 - x1}
                          height={y2 - y1}
                          rx={3}
                          fill="rgba(251, 191, 36, 0.12)"
                          stroke="#fbbf24"
                          strokeWidth={2.5}
                          vectorEffect="non-scaling-stroke"
                        >
                          <title>
                            {`Objeto ${index + 1} — confiança ${formatPercent(
                              detection.confianca,
                            )}`}
                          </title>
                        </rect>
                      );
                    })}
                  </svg>
                )}
              </div>
            ) : (
              <div className="mt-4 flex min-h-48 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-500">
                <FileText size={28} />
              </div>
            )}
            {showPhoto && boxDetections.length > 0 && (
              <p className="mt-3 text-[11px] text-slate-500">
                {`Contornos amarelos destacam ${boxDetections.length} ${
                  boxDetections.length === 1
                    ? "objeto reconhecido"
                    : "objetos reconhecidos"
                } pelo modelo.`}
              </p>
            )}
          </section>

          <section className="rounded-xl border border-white/10 bg-[#050506] p-4">
            <div className="flex items-center gap-2">
              <Gauge size={15} className="text-amber-300" />
              <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-300">
                Capacidade de escoamento cadastrada
              </h3>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              {capacityStats.map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-lg border border-white/5 bg-white/[0.03] p-3"
                >
                  <span className="block text-[10px] text-slate-500">{label}</span>
                  <strong className="mt-1 block text-sm text-slate-200">
                    {formatNumber(value)}
                  </strong>
                  <span className="text-[10px] text-slate-500">m³/s</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              A capacidade cadastrada não representa, isoladamente, o volume de água
              observado na via.
            </p>
            {analysis.bueiros_menor_capacidade?.length ? (
              <div className="mt-4 border-t border-white/10 pt-3">
                <p className="mb-2 text-[10px] uppercase tracking-[0.14em] text-slate-500">
                  Menores capacidades cadastradas
                </p>
                <div className="space-y-2">
                  {analysis.bueiros_menor_capacidade.map((drain) => (
                    <div
                      key={drain.id_bueiro}
                      className="flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="truncate text-slate-400">
                        #{drain.id_bueiro} · {drain.via}
                      </span>
                      <strong className="shrink-0 text-slate-200">
                        {formatNumber(drain.capacidade_escoamento_m3_s)} m³/s
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        </div>

        <section className="rounded-xl border border-white/10 bg-[#050506] p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Activity size={15} className="text-amber-300" />
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-300">
              Probabilidades por classe
            </h3>
          </div>
          {probabilities.length ? (
            <div className="mt-5 space-y-5">
              {probabilities.map(([label, value]) => {
                const percentage = Math.max(0, Math.min(1, value)) * 100;
                const color =
                  probabilityColor[label.toLowerCase()] ?? "bg-sky-400";
                return (
                  <div key={label}>
                    <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                      <span className="text-slate-300">{label}</span>
                      <strong className="text-white">{formatPercent(value)}</strong>
                    </div>
                    <div
                      className="h-2 overflow-hidden rounded-full bg-white/10"
                      role="img"
                      aria-label={`${label}: ${formatPercent(value)}`}
                    >
                      <div
                        className={`h-full rounded-full ${color}`}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-slate-500">
              A API não retornou probabilidades por classe.
            </p>
          )}
          <p className="mt-5 border-t border-white/10 pt-3 text-[11px] leading-relaxed text-slate-500">
            As classes mostram a distribuição da resposta do modelo. Assertividade
            não significa acurácia validada.
          </p>
          <p className="mt-2 text-[11px] text-slate-500">
            Acurácia:{" "}
            {analysis.acuracia_modelo === null
              ? "não informada pela API"
              : formatPercent(analysis.acuracia_modelo)}
          </p>
        </section>
      </div>

      {hourlyForecast.length > 0 && (
        <HourlyProbabilityChart hours={hourlyForecast} />
      )}

      <section className="rounded-xl border border-white/10 bg-[#050506] p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <Trash2 size={16} className="text-amber-300" />
          <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-300">
            Análise de resíduos na imagem
          </h3>
        </div>
        {analysis.analise_imagem?.disponivel === false ? (
          <p className="mt-4 text-sm text-slate-400">
            {imageAnalysis.erro ?? "A API não disponibilizou a análise visual para esta imagem."}
          </p>
        ) : imageAnalysis ? (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-3">
                <span className="text-[10px] uppercase tracking-wider text-slate-500">
                  Classificação
                </span>
                <p className="mt-1 text-sm text-white">
                  {imageAnalysis.tem_lixo === undefined
                    ? "Não informada"
                    : imageAnalysis.tem_lixo
                      ? "Resíduos detectados"
                      : "Nenhum resíduo detectado"}
                </p>
              </div>
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-3">
                <span className="text-[10px] uppercase tracking-wider text-slate-500">
                  Itens classificados
                </span>
                <p className="mt-1 text-sm text-white">
                  {formatNumber(imageAnalysis.quantidade_lixo, 0)}
                </p>
              </div>
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-3">
                <span className="text-[10px] uppercase tracking-wider text-slate-500">
                  Confiança da análise visual
                </span>
                <p className="mt-1 text-sm text-white">
                  {formatPercent(imageAnalysis.assertividade)}
                </p>
              </div>
            </div>
            {(imageAnalysis.imagem || imageAnalysis.confianca_minima !== undefined) && (
              <p className="mt-3 text-[11px] text-slate-500">
                {imageAnalysis.imagem &&
                  `Imagem analisada: ${formatNumber(imageAnalysis.imagem.largura, 0)} × ${formatNumber(imageAnalysis.imagem.altura, 0)} px.`}{" "}
                {imageAnalysis.confianca_minima !== undefined &&
                  `Limiar mínimo de confiança: ${formatPercent(imageAnalysis.confianca_minima)}.`}
              </p>
            )}
            {metrics && (
              <div className="mt-4 border-t border-white/10 pt-4">
                <div className="mb-3 flex items-center gap-2">
                  <Gauge size={14} className="text-slate-400" />
                  <p className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
                    Métricas do detector de imagem
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {imageStats.map(([label, value]) => (
                    <div key={label} className="text-sm">
                      <span className="block text-[10px] text-slate-500">{label}</span>
                      <strong className="text-slate-200">{formatPercent(value)}</strong>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                  Essas métricas descrevem o detector de resíduos avaliado; não são
                  medidas de acurácia do classificador de alagamento.
                </p>
              </div>
            )}
            {imageAnalysis.deteccoes?.length ? (
              <div className="mt-4 border-t border-white/10 pt-4">
                <p className="mb-3 text-[10px] uppercase tracking-[0.14em] text-slate-400">
                  Confiança por detecção
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {imageAnalysis.deteccoes.map((detection, index) => (
                    <div
                      key={`${index}-${detection.confianca}`}
                      className="rounded-lg border border-white/5 bg-white/[0.03] p-3"
                    >
                      <span className="block text-[10px] text-slate-500">
                        Item {index + 1}
                      </span>
                      <strong className="text-sm text-slate-200">
                        {formatPercent(detection.confianca)}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <p className="mt-4 text-sm text-slate-400">
            A API não retornou informações da análise visual.
          </p>
        )}
        {analysis.aviso_lixo && (
          <p role="status" className="mt-4 text-xs text-amber-200">
            {analysis.aviso_lixo}
          </p>
        )}
      </section>
    </div>
  );
}

export default function PhotoReportModal({
  forecast,
  location,
  locationNotice,
  statusAnalysis,
  demoNotice,
  saving = false,
  saveError,
  onSave,
  onHistory,
  onNewReport,
  onClose,
}: PhotoReportModalProps) {
  const [history, setHistory] = useState<SavedPhotoReport[]>([]);
  const [activeReport, setActiveReport] = useState<SavedPhotoReport | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const report = activeReport ?? {
    id: "current",
    savedAt: new Date().toISOString(),
    photoName: location.imagem?.name ?? "Imagem não enviada",
    street: location.rua,
    forecast,
    statusAnalysis,
  };
  const isCurrentReport = activeReport === null;
  const probability = Math.round(report.forecast.probabilidade_dia * 100);
  const analysis = report.statusAnalysis;
  const analysisStatus = analysis?.status ?? "Status não informado";
  const statusProbabilities = Object.entries(analysis?.probabilidades ?? {})
    .filter(([, value]) => Number.isFinite(value))
    .sort(([, first], [, second]) => second - first);
  const imageAnalysis = analysis?.analise_imagem;
  const imageMetrics = imageAnalysis?.metricas_modelo;
  const riskColor =
    report.forecast.nivel_risco.toLowerCase().includes("alto")
      ? "text-red-300 border-red-400/20 bg-red-500/10"
      : report.forecast.nivel_risco.toLowerCase().includes("moderado")
        ? "text-amber-300 border-amber-400/20 bg-amber-500/10"
        : "text-emerald-300 border-emerald-400/20 bg-emerald-500/10";
  const hours = report.forecast.horarios ?? [];

  useEffect(() => {
    if (!isCurrentReport) {
      setPhotoUrl(null);
      return;
    }

    if (!location.imagem) {
      setPhotoUrl(null);
      return;
    }

    const url = URL.createObjectURL(location.imagem);
    setPhotoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [isCurrentReport, location.imagem]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(historyStorageKey);
      if (!saved) return;

      const parsed: unknown = JSON.parse(saved);
      if (!Array.isArray(parsed)) {
        throw new Error("Formato de histórico inválido.");
      }
      setHistory(parsed.filter(isSavedPhotoReport));
    } catch {
      setHistoryError("Não foi possível carregar o histórico salvo neste navegador.");
    }
  }, []);

  const saveToHistory = () => {
    const savedReport: SavedPhotoReport = {
      ...report,
      id: `${Date.now()}`,
      savedAt: new Date().toISOString(),
    };
    const nextHistory = [savedReport, ...history];

    try {
      localStorage.setItem(historyStorageKey, JSON.stringify(nextHistory));
      setHistory(nextHistory);
      setFeedback("Relatório salvo no histórico.");
      setHistoryError("");
    } catch {
      setFeedback("");
      setHistoryError("Não foi possível salvar o relatório no histórico do navegador.");
    }
  };

  const printReport = async () => {
    if (isCurrentReport && location.imagem && !photoUrl) {
      setHistoryError("A imagem ainda está sendo carregada. Tente imprimir novamente.");
      return;
    }

    const images = Array.from(
      document.querySelectorAll<HTMLImageElement>("#photo-report-print-root img"),
    );
    try {
      await Promise.all(images.map((image) => image.decode()));
    } catch {
      setHistoryError("Não foi possível carregar a imagem para a pré-visualização do PDF.");
      return;
    }

    setHistoryError("");
    window.print();
  };

  const downloadReport = () => {
    const analysisContent = analysis
      ? [
          `Resultado da análise: ${analysisStatus}`,
          `Alagamento identificado: ${
            analysis.alagamento === undefined
              ? "Não informado"
              : analysis.alagamento
                ? "Sim"
                : "Não"
          }`,
          `Chuva acumulada nas últimas 3 horas: ${formatNumber(
            analysis.chuva_ultimas_3h_mm,
          )} mm`,
          `Bueiros encontrados: ${formatNumber(analysis.qtd_bueiros, 0)}`,
          `Capacidade média de escoamento: ${formatNumber(
            analysis.capacidade_escoamento_m3_s?.media,
          )} m³/s`,
          `Faixa de capacidade: ${formatNumber(
            analysis.capacidade_escoamento_m3_s?.min,
          )}–${formatNumber(analysis.capacidade_escoamento_m3_s?.max)} m³/s`,
          "BUEIROS COM MENOR CAPACIDADE CADASTRADA",
          ...(analysis.bueiros_menor_capacidade?.map(
            (drain) =>
              `#${drain.id_bueiro} — ${drain.via}: ${formatNumber(
                drain.capacidade_escoamento_m3_s,
              )} m³/s`,
          ) ?? ["Sem registros detalhados"]),
          `Assertividade do classificador: ${formatPercent(
            analysis.assertividade,
          )}`,
          `Acurácia do modelo: ${
            analysis.acuracia_modelo === null
              ? "Não informada pela API"
              : formatPercent(analysis.acuracia_modelo)
          }`,
          "",
          "PROBABILIDADES POR CLASSE",
          ...statusProbabilities.map(
            ([label, value]) => `${label}: ${formatPercent(value)}`,
          ),
          "",
          "ANÁLISE DA IMAGEM",
          `Análise disponível: ${
            imageAnalysis?.disponivel === undefined
              ? "Não informado"
              : imageAnalysis.disponivel
                ? "Sim"
                : "Não"
          }`,
          `Objetos classificados como resíduos: ${
            imageAnalysis?.quantidade_lixo === undefined
              ? "Não informado"
              : imageAnalysis.quantidade_lixo
          }`,
          `Assertividade da análise visual: ${formatPercent(
            imageAnalysis?.assertividade,
          )}`,
          `Precisão do detector: ${formatPercent(imageMetrics?.precisao)}`,
          `Recall do detector: ${formatPercent(imageMetrics?.recall)}`,
          `mAP50: ${formatPercent(imageMetrics?.mAP50)}`,
          `mAP50-95: ${formatPercent(imageMetrics?.mAP50_95)}`,
          `Confiança por detecção: ${
            imageAnalysis?.deteccoes
              ?.map((detection) => formatPercent(detection.confianca))
              .join(", ") || "Não informado"
          }`,
          ...(analysis.aviso_localizacao
            ? [
                "",
                "Aviso: A localização não foi encontrada em nossa base de dados disponível.",
              ]
            : []),
          ...(analysis.aviso_lixo ? [`Aviso da análise de imagem: ${analysis.aviso_lixo}`] : []),
          "",
          "As métricas do detector de imagem não representam a probabilidade de alagamento.",
        ]
      : [
          `Probabilidade de alagamento: ${probability}%`,
          `Nível de risco: ${report.forecast.nivel_risco}`,
          `Condição atual: ${report.forecast.condicao_atual}`,
          "",
          "HORÁRIOS CRÍTICOS",
          ...hours.map(
            ({ hora, prob_alagamento }) =>
              `${String(hora).padStart(2, "0")}:00 — ${Math.round(prob_alagamento * 100)}%`,
          ),
          "",
          "DETALHES",
          report.forecast.detalhes_alerta,
          "",
          "RECOMENDAÇÕES",
          ...report.forecast.recomendacoes.map(
            (recommendation) => `- ${recommendation}`,
          ),
        ];
    const content = [
      analysis
        ? "RELATÓRIO DE ANÁLISE DE ALAGAMENTO"
        : "RELATÓRIO DE PREVISÃO DE ALAGAMENTO",
      ...(analysis
        ? [
            `Local consultado: ${
              analysis.criterio_busca?.rua ?? report.street
            }`,
          ]
        : [
            `Distrito: ${report.forecast.distrito}`,
            `Localização informada: ${formatLocation(report) || "Não informada"}`,
          ]),
      `Foto: ${report.photoName}`,
      `Consultado em: ${
        analysis?.data_hora_consulta
          ? formatDateTime(analysis.data_hora_consulta)
          : new Date().toLocaleString("pt-BR")
      }`,
      "",
      ...analysisContent,
    ].join("\n");
    const url = URL.createObjectURL(
      new Blob([content], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    const fileLocation =
      analysis?.criterio_busca?.rua ?? report.forecast.distrito;
    link.download = `relatorio-alagamento-${fileLocation
      .toLowerCase()
      .replace(/\s+/g, "-")}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const chartPoints = hours.map((item, index) => {
    const x = hours.length < 2 ? 200 : 24 + (index / (hours.length - 1)) * 352;
    const probability = Math.min(1, Math.max(0, item.prob_alagamento));
    const y = 132 - probability * 100;
    return { x, y, hour: item.hora, probability };
  });
  const chartPath = chartPoints
    .map(({ x, y }, index) => `${index === 0 ? "M" : "L"} ${x} ${y}`)
    .join(" ");

  return (
    <div
      id="photo-report-print-root"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        id="photo-report-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="photo-report-title"
        className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-white/15 bg-[#09090B] p-5 shadow-2xl sm:p-7"
      >
        <style>{`
          @media print {
            html, body {
              height: auto !important;
              min-height: min-content !important;
              overflow: visible !important;
            }
            body * { visibility: hidden !important; }
            body:has(#photo-report-print-root)
              *:has(#photo-report-print-root):not(#photo-report-print-root) {
              display: contents !important;
            }
            body:has(#photo-report-print-root)
              *:not(:has(#photo-report-print-root)):not(#photo-report-print-root):not(#photo-report-print-root *) {
              display: none !important;
            }
            #photo-report-print-root,
            #photo-report-print-root * { visibility: visible !important; }
            #photo-report-print-root {
              position: static !important;
              inset: auto !important;
              display: block !important;
              width: auto !important;
              height: auto !important;
              min-height: 0 !important;
              overflow: visible !important;
              padding: 0 !important;
              background: white !important;
              backdrop-filter: none !important;
            }
            #photo-report-dialog {
              position: static !important;
              inset: auto !important;
              display: block !important;
              width: 100% !important;
              max-width: none !important;
              height: auto !important;
              max-height: none !important;
              overflow: visible !important;
              margin: 0 !important;
              padding: 0 !important;
              border: 0 !important;
              border-radius: 0 !important;
              background: white !important;
              color: #09090b !important;
              box-shadow: none !important;
            }
            #photo-report-image {
              display: block !important;
              visibility: visible !important;
              width: 100% !important;
              max-width: 100% !important;
              max-height: none !important;
              height: auto !important;
              object-fit: contain !important;
            }
          }
        `}</style>
        <header className="mb-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {showHistory && (
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                aria-label="Voltar ao relatório"
                className="rounded-lg border border-white/10 p-2 text-slate-300 transition hover:bg-white/10"
              >
                <ArrowLeft size={17} />
              </button>
            )}
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">
                {analysis ? "Análise por foto e localização" : "Previsão por foto"}
              </p>
              <h2
                id="photo-report-title"
                className="mt-1 text-2xl font-light tracking-wide text-white"
              >
                {showHistory
                  ? "Histórico"
                  : analysis
                    ? "Relatório de alagamento"
                    : "Relatório"}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onHistory && (
              <button type="button" onClick={onHistory}
                className="flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs text-slate-300 transition hover:border-white/30 hover:bg-white/5">
                <History size={15} />
                <span>Histórico da conta</span>
              </button>
            )}
            {!showHistory && (history.length > 0 || historyError) && (
              <button
                type="button"
                onClick={() => {
                  setShowHistory(true);
                  setFeedback("");
                  setHistoryError("");
                }}
                className="flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs text-slate-300 transition hover:border-white/30 hover:bg-white/5"
              >
                <History size={15} />
                <span>Histórico local antigo</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar relatório"
              className="rounded-lg border border-white/10 p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        {demoNotice && (
          <p className="mb-5 rounded-lg border border-amber-400/20 bg-amber-500/10 p-3 text-sm text-amber-200">
            {demoNotice}
          </p>
        )}
        {locationNotice &&
          !analysis?.aviso_localizacao &&
          isCurrentReport &&
          !showHistory && (
          <p
            role="status"
            className="mb-5 rounded-lg border border-amber-400/20 bg-amber-500/10 p-3 text-sm text-amber-200"
          >
            {locationNotice}
          </p>
        )}

        {showHistory ? (
          <div className="space-y-3">
            {historyError && (
              <p role="alert" className="rounded-lg border border-red-400/20 bg-red-500/10 p-3 text-sm text-red-200">
                {historyError}
              </p>
            )}
            {history.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 p-10 text-center">
                <History className="mx-auto mb-3 text-slate-500" size={24} />
                <p className="text-sm text-slate-300">Nenhum relatório salvo ainda.</p>
                <p className="mt-1 text-xs text-slate-500">
                  Salve um relatório para encontrá-lo aqui depois.
                </p>
              </div>
            ) : (
              history.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => {
                    setActiveReport(item);
                    setShowHistory(false);
                    setFeedback("");
                    setHistoryError("");
                  }}
                  className="flex w-full flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-left transition hover:border-white/25 hover:bg-white/[0.05] sm:flex-row sm:items-center sm:justify-between"
                >
                  <span>
                    <span className="block text-sm font-medium text-white">
                      {item.statusAnalysis?.status ?? item.forecast.distrito}
                    </span>
                    <span className="mt-1 block text-xs text-slate-400">
                      {item.statusAnalysis
                        ? item.statusAnalysis.criterio_busca?.rua ?? item.street
                        : formatLocation(item) || item.photoName}
                    </span>
                  </span>
                  <span className="flex items-center gap-3 text-xs text-slate-400">
                    <span>{new Date(item.savedAt).toLocaleString("pt-BR")}</span>
                    <strong className="text-white">
                      {item.statusAnalysis
                        ? formatPercent(item.statusAnalysis.assertividade)
                        : `${Math.round(item.forecast.probabilidade_dia * 100)}%`}
                    </strong>
                  </span>
                </button>
              ))
            )}
          </div>
        ) : (
          <>
            {analysis ? (
              <StatusReportDetails
                analysis={analysis}
                location={analysis.criterio_busca?.rua ?? report.street}
                photoName={report.photoName}
                photoUrl={photoUrl}
                showPhoto={isCurrentReport}
              />
            ) : (
            <div className="grid gap-5 md:grid-cols-2">
              <div className="space-y-4">
                <div className="flex min-h-40 items-center gap-4 rounded-xl border border-white/10 bg-[#050506] p-4">
                  {isCurrentReport ? (
                    photoUrl && (
                      <img
                        src={photoUrl ?? undefined}
                        alt={`Foto enviada: ${report.photoName}`}
                        className="h-28 w-28 rounded-lg border border-white/10 object-cover"
                      />
                    )
                  ) : (
                    <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-500">
                      <FileText size={28} />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">
                      Local monitorado
                    </p>
                    <p className="mt-2 flex items-start gap-2 text-sm text-white">
                      <MapPin size={15} className="mt-0.5 shrink-0 text-amber-300" />
                      <span>{formatLocation(report) || report.forecast.distrito}</span>
                    </p>
                    <p className="mt-2 truncate text-xs text-slate-500" title={report.photoName}>
                      {report.photoName}
                    </p>
                    <span className={`mt-3 inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${riskColor}`}>
                      Risco {report.forecast.nivel_risco}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#050506] p-4">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">
                    Resumo da previsão
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-slate-200">
                    {report.forecast.detalhes_alerta}
                  </p>
                  <div className="mt-4 flex items-center gap-2 text-xs text-slate-400">
                    {report.forecast.alerta_ativo ? (
                      <AlertTriangle size={14} className="text-amber-300" />
                    ) : (
                      <ShieldCheck size={14} className="text-emerald-300" />
                    )}
                    {report.forecast.condicao_atual}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#050506] p-4 sm:p-5">
                <div className="flex items-center gap-2">
                  <Clock3 size={15} className="text-amber-300" />
                  <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-300">
                    Horários de alagamento
                  </h3>
                </div>
                {chartPoints.length > 0 ? (
                  <>
                    <svg
                      viewBox="0 0 400 160"
                      role="img"
                      aria-label="Gráfico de probabilidade de alagamento por horário"
                      className="mt-5 w-full overflow-visible"
                    >
                      {[32, 82, 132].map((y) => (
                        <line
                          key={y}
                          x1="24"
                          x2="376"
                          y1={y}
                          y2={y}
                          stroke="rgba(255,255,255,0.08)"
                          strokeDasharray="4 5"
                        />
                      ))}
                      {chartPath && (
                        <path
                          d={chartPath}
                          fill="none"
                          stroke="#fbbf24"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                      {chartPoints.map(({ x, y, hour, probability }) => (
                        <g key={`${hour}-${x}`}>
                          <circle cx={x} cy={y} r="5" fill="#fbbf24" />
                          <text
                            x={x}
                            y="153"
                            fill="#94a3b8"
                            fontSize="10"
                            textAnchor="middle"
                          >
                            {String(hour).padStart(2, "0")}h
                          </text>
                          <title>{`${hour}h: ${Math.round(probability * 100)}%`}</title>
                        </g>
                      ))}
                    </svg>
                    {/* <div className="mt-2 grid grid-cols-3 gap-2">
                      {hours.map(({ hora, prob_alagamento }) => (
                        <div
                          key={hora}
                          className="rounded-lg border border-white/5 bg-white/[0.03] px-2 py-2 text-center"
                        >
                          <span className="block text-[10px] text-slate-500">
                            {String(hora).padStart(2, "0")}h
                          </span>
                          <strong className="mt-1 block text-xs text-slate-200">
                            {Math.round(prob_alagamento * 100)}%
                          </strong>
                        </div>
                      ))}
                    </div> */}
                  </>
                ) : (
                  <p className="py-12 text-center text-sm text-slate-500">
                    Não há dados horários disponíveis para esta previsão.
                  </p>
                )}
              </div>
            </div>
            )}

            <div className="mt-5 flex flex-col gap-4 rounded-xl border border-amber-300/15 bg-amber-300/[0.04] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-slate-400">
                  {analysis ? "Resultado principal" : "Probabilidade de alagar"}
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <strong
                    className={`font-light text-white ${
                      analysis ? "text-2xl sm:text-3xl" : "text-4xl"
                    }`}
                  >
                    {analysis ? analysis.status ?? "Classificação indisponível" : `${probability}%`}
                  </strong>
                  <span className="text-xs text-slate-400">
                    {analysis
                      ? `assertividade: ${formatPercent(analysis.assertividade)}`
                      : "nas próximas horas"}
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-2 sm:min-w-52">
                <button
                  type="button"
                  onClick={onNewReport ?? downloadReport}
                  className="flex items-center justify-center gap-2 rounded-lg border border-white/15 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
                >
                  <FileText size={15} />
                  {onNewReport ? "Gerar outro relatório" : "Gerar Outro Relatório"}
                </button>
                {isCurrentReport && <button
                  type="button"
                  onClick={onSave ?? saveToHistory}
                  disabled={saving}
                  className="flex items-center justify-center gap-2 rounded-lg border border-white/15 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Save size={15} />
                  {saving ? "Salvando..." : "Salvar no histórico"}
                </button>}
                <button
                  type="button"
                  onClick={printReport}
                  className="flex items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 py-2.5 text-xs font-bold text-black transition hover:bg-amber-300"
                >
                  <Download size={15} />
                  Baixar PDF
                </button>
              </div>
            </div>
            {feedback && (
              <p role="status" className="mt-3 text-right text-xs text-emerald-300">
                {feedback}
              </p>
            )}
            {historyError && (
              <p role="alert" className="mt-3 text-right text-xs text-red-300">
                {historyError}
              </p>
            )}
            {saveError && (
              <p role="alert" className="mt-3 text-right text-xs text-red-300">{saveError}</p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
