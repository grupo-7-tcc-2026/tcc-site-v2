export function reportFilename(location: string, consultationDate: string | undefined, savedDate: string): string {
  const safeLocation = location
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 100) || "Localizacao_nao_informada";

  const datePart = (value: string | undefined) => {
    if (!value || Number.isNaN(Date.parse(value))) return undefined;
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})/);
    return match ? `${match[1]}${match[2]}${match[3]}_${match[4]}${match[5]}${match[6]}` : undefined;
  };
  const date = datePart(consultationDate) ?? datePart(savedDate) ?? "Data_nao_informada";
  return `Previsao_${safeLocation}_${date}`;
}
