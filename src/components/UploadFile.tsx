import { DragEvent, FormEvent, useRef, useState } from "react";
import { Check, ImagePlus, Upload } from "lucide-react";
import { PhotoReportLocation } from "../types";

const acceptedFileTypes = ["image/png", "image/jpeg", "image/webp"];

interface UploadFileProps {
  canCalculate: boolean;
  onCalculate: (location: PhotoReportLocation, locationNotice?: string) => void;
}

const locationNotice =
  "A localização não foi encontrada em nossa base de dados disponível.";

export default function UploadFile({
  canCalculate,
  onCalculate,
}: UploadFileProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [street, setStreet] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitNotice, setSubmitNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectFile = (file: File | undefined) => {
    if (!file) return;
    if (!acceptedFileTypes.includes(file.type)) {
      setSubmitError("Selecione uma imagem PNG, JPG ou WEBP.");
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
    if (!selectedFile) {
      setSubmitError("Envie uma foto para calcular a previsão.");
      return;
    }
    if (!canCalculate) {
      setSubmitError("A previsão do distrito ainda não está disponível.");
      return;
    }
    if (!street.trim()) {
      setSubmitError("Informe a rua.");
      return;
    }

    const location = { imagem: selectedFile, rua: street.trim() };
    setSubmitError("");
    setSubmitNotice("");
    setIsSubmitting(true);

    try {
      const locationNotFound = await handlePhotoForecast(location);
      const notice = locationNotFound ? locationNotice : undefined;
      setSubmitNotice(notice ?? "");
      onCalculate(location, notice);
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
  ): Promise<boolean> => {
    const formData = new FormData();
    formData.append("imagem", location.imagem, location.imagem.name);
    formData.append("rua", location.rua);

    const response = await fetch(
      `${import.meta.env.VITE_APP_URL}/status-alagamento`,
      {
        method: "POST",
        body: formData,
      },
    );
    if (!response.ok) {
      throw new Error("Erro ao gerar relatório. Tente novamente mais tarde.");
    }

    const body = await response.text();
    if (!body) return false;

    const data: unknown = JSON.parse(body);
    return (
      typeof data === "object" &&
      data !== null &&
      Object.prototype.hasOwnProperty.call(data, "aviso_localizacao")
    );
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
        className={`group flex min-h-[420px] w-full cursor-pointer flex-col items-center justify-center rounded-[15px] border transition-colors focus:outline-none focus:ring-2 focus:ring-white/40 ${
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
            <p className="mt-2 text-xs text-[#858585]">
              Clique para escolher outra foto
            </p>
          </>
        ) : (
          <>
            <p className="text-sm font-semibold text-[#aaa] transition-colors group-hover:text-white">
              Clique ou arraste uma foto
            </p>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-[#777]">
              <ImagePlus size={13} />
              PNG, JPG, WEBP
            </p>
          </>
        )}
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
