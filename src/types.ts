export interface HorarioCritico {
  hora: number;
  prob_alagamento: number;
  intensidade_chuva?: string;
}

export interface ClimaAtual {
  rain: number;
  relative_humidity: number;
  temperature: number;
}

export interface ClimatePrevisao {
  distrito: string;
  horario_analise: string;
  data_analise: string;
  fonte: string;
  probabilidade_dia: number;
  nivel_risco: "Baixo" | "Moderado" | "Alto" | "Muito Alto" | string;
  temperatura: number;
  humidade: number;
  precipitacao_estimada: number;
  condicao_atual: string;
  alerta_ativo: boolean;
  detalhes_alerta: string;
  recomendacoes: string[];
  horarios: HorarioCritico[];
  clima_atual: ClimaAtual;
  data_hora_captura: string;
  erro_api?: boolean;
}

export interface PhotoReportLocation {
  imagem?: File;
  rua: string;
}

export interface StatusAlagamentoResponse {
  data_hora_consulta?: string;
  distrito?: string;
  previsao_distrito?: {
    data?: string;
    data_hora_captura?: string;
    probabilidade_dia?: number;
    horarios?: HorarioCritico[];
  };
  criterio_busca?: {
    tipo?: string;
    rua?: string;
    lat?: number;
    long?: number;
    raio_m?: number;
  };
  chuva_ultimas_3h_mm?: number;
  qtd_bueiros?: number;
  capacidade_escoamento_m3_s?: {
    min?: number;
    media?: number;
    max?: number;
  };
  bueiros_menor_capacidade?: Array<{
    id_bueiro: number;
    via: string;
    capacidade_escoamento_m3_s: number;
  }>;
  status?: string;
  alagamento?: boolean;
  probabilidades?: Record<string, number>;
  assertividade?: number;
  acuracia_modelo?: number | null;
  analise_imagem?: {
    disponivel?: boolean;
    erro?: string;
    tem_lixo?: boolean;
    quantidade_lixo?: number;
    assertividade?: number;
    confianca_minima?: number;
    imagem?: {
      largura?: number;
      altura?: number;
    };
    deteccoes?: Array<{
      confianca: number;
      caixa?: {
        x1: number;
        y1: number;
        x2: number;
        y2: number;
      };
    }>;
    metricas_modelo?: {
      precisao?: number;
      recall?: number;
      mAP50?: number;
      mAP50_95?: number;
    };
  };
  aviso_localizacao?: string;
  aviso_lixo?: string | null;
}

export interface District {
  id: number;
  nome: string;
  regiao: "Norte" | "Sul" | "Leste" | "Oeste" | "Centro";
  região?: string;
  lat: number;
  long: number;
}
