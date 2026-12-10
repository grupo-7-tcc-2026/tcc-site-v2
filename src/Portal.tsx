import { useEffect, useRef, useState, type FormEvent } from "react";
import App from "./App";
import UploadFile, { parseStatusAlagamentoResponse } from "./components/UploadFile";
import PhotoReportModal, { StatusReportDetails } from "./components/PhotoReportModal";
import { ClimatePrevisao, PhotoReportLocation, StatusAlagamentoResponse } from "./types";
import { LogOut, UserRound } from "lucide-react";
import { reportFilename } from "./reportFilename";

type Page = "geral" | "rua" | "historico" | "login" | "cadastro";
type User = { id: number; name: string; email: string };
type Report = {
  id: number;
  region: string | null;
  address: string | null;
  probability: number | string | null;
  created_at: string;
  status_result: Record<string, unknown> | null;
};
type Draft = {
  address: string;
  file?: File;
  statusAnalysis?: StatusAlagamentoResponse;
  statusResult?: Record<string, unknown>;
  locationNotice?: string;
};
const demoForecast = (address: string): ClimatePrevisao => ({
  distrito: address,
  horario_analise: new Date().toLocaleTimeString("pt-BR"),
  data_analise: new Date().toLocaleDateString("pt-BR"),
  fonte: "Demonstração",
  probabilidade_dia: 0.5,
  nivel_risco: "Moderado",
  temperatura: 0,
  humidade: 0,
  precipitacao_estimada: 0,
  condicao_atual: "A foto não foi analisada.",
  alerta_ativo: false,
  detalhes_alerta: "Este resultado é fictício e não utiliza dados meteorológicos.",
  recomendacoes: [],
  horarios: [],
  clima_atual: { rain: 0, relative_humidity: 0, temperature: 0 },
  data_hora_captura: new Date().toISOString(),
});
const API = import.meta.env.VITE_APP_URL;
const input = "w-full rounded-lg border border-white/15 bg-[#050506] p-3 text-sm text-white focus:outline-none focus:border-red-400";
const button = "rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300 hover:bg-red-500/20 disabled:opacity-50";
const panel = "rounded-2xl border border-white/10 bg-[#09090b] p-6";
class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  if (!API) throw new Error("A URL da API não está configurada.");
  const headers = new Headers(options.headers);
  if (options.body) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${API.replace(/\/$/, "")}${path}`, { ...options, headers });
  if (!response.ok) {
    let message = `Erro na API (${response.status}).`;
    if (response.headers.get("content-type")?.includes("application/json")) {
      const body = await response.json();
      if (typeof body.detail === "string") message = body.detail;
      else if (Array.isArray(body.detail)) {
        const issues = body.detail.flatMap((item: unknown) => {
          if (!item || typeof item !== "object") return [];
          const issue = item as { loc?: unknown; msg?: unknown };
          if (typeof issue.msg !== "string") return [];
          const location = Array.isArray(issue.loc)
            ? issue.loc.filter(
                (part): part is string | number =>
                  typeof part === "string" || typeof part === "number",
              )
            : [];
          const field = location.slice(1).join(".");
          return [field ? `${field}: ${issue.msg}` : issue.msg];
        });
        if (issues.length) message = issues.join("; ");
      }
    }
    throw new ApiError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

function getPage(): Page {
  const page = window.location.hash.slice(1);
  return page === "rua" || page === "historico" || page === "login" || page === "cadastro" ? page : "geral";
}

function fileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    reader.onload = () => {
      if (typeof reader.result !== "string" || !reader.result.includes(",")) {
        reject(new Error("Não foi possível ler a imagem."));
      } else {
        resolve(reader.result.slice(reader.result.indexOf(",") + 1));
      }
    };
    reader.readAsDataURL(file);
  });
}

export default function Portal() {
  const [page, setPage] = useState<Page>(getPage);
  const [token, setToken] = useState(() => sessionStorage.getItem("sessionToken") || "");
  const [user, setUser] = useState<User | null>(null);
  const [sessionLoading, setSessionLoading] = useState(Boolean(token));
  const [draft, setDraft] = useState<Draft | null>(null);
  const [showReport, setShowReport] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const update = () => setPage(getPage());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  useEffect(() => {
    if (!token) { setUser(null); setSessionLoading(false); return; }
    setSessionLoading(true);
    request<User>("/auth/me", {}, token).then(setUser).catch((err) => {
      console.error(err);
      if (err instanceof ApiError && err.status === 401) {
        setError("Sessão expirada. Faça login novamente.");
        sessionStorage.removeItem("sessionToken");
        setToken("");
      } else {
        setError("Não foi possível validar a sessão. Verifique a conexão e recarregue a página.");
      }
    }).finally(() => setSessionLoading(false));
  }, [token]);

  function navigate(next: Page) {
    setError("");
    setNotice("");
    window.location.hash = next;
    setPage(next);
  }

  async function logout() {
    setBusy(true);
    try {
      await request<void>("/auth/logout", { method: "POST" }, token);
      sessionStorage.removeItem("sessionToken");
      setToken("");
      setUser(null);
      navigate("geral");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível sair.");
    } finally { setBusy(false); }
  }

  async function saveReport(report: Draft) {
    setDraft(report);
    if (!user || !token) {
      navigate("login");
      setNotice("Faça login para salvar o relatório. Seus dados permanecem nesta aba.");
      return;
    }
    if (!report.statusResult) {
      setError("O resultado da consulta não está disponível. Gere o relatório novamente.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await request("/reports", { method: "POST", body: JSON.stringify({
        status_result: report.statusResult,
        address: report.address,
        ...(report.file ? { image: await fileBase64(report.file) } : {}),
      }) }, token);
      setShowReport(false);
      navigate("historico");
      setNotice("Relatório salvo no histórico.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar o relatório.");
    } finally { setBusy(false); }
  }

  return <div className="min-h-screen bg-[#030303] text-slate-200">
    <nav aria-label="Navegação principal" className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#09090b] px-6 py-4">
      {(["geral", "rua", "historico"] as const).map((item) =>
        <button key={item} onClick={() => navigate(item)} aria-current={page === item ? "page" : undefined}
          className={`rounded px-4 py-2 text-sm capitalize ${page === item ? "bg-red-500/20 text-red-300" : "text-slate-400 hover:text-white"}`}>{item === "historico" ? "Histórico" : item === 'rua' ? 'Previsão por Rua' : item}</button>)}
      <div className="ml-auto flex items-center gap-3 text-sm">
        {sessionLoading ? <span>Validando sessão...</span> : user ? <>
          <span className="flex items-center gap-2"><UserRound size={16} />{user.name}</span>
          <button onClick={logout} disabled={busy} className="flex items-center gap-1 text-slate-400 hover:text-white"><LogOut size={15} /> Sair</button>
        </> : <button className={button} onClick={() => navigate("login")}>Login</button>}
      </div>
    </nav>
    {notice && <p role="status" className="mx-auto mt-4 max-w-5xl px-6 text-sm text-emerald-300">{notice}</p>}
    {error && <p role="alert" className="mx-auto mt-4 max-w-5xl px-6 text-sm text-red-300">{error}</p>}
    {page === "geral" ? <App
      savingReport={busy || sessionLoading}
      saveError={error}
      onHistory={() => navigate("historico")}
      onSaveReport={(location: PhotoReportLocation, locationNotice, statusAnalysis, statusResult) =>
        saveReport({ address: location.rua, file: location.imagem, locationNotice, statusAnalysis, statusResult })}
    /> : <main className="mx-auto max-w-5xl px-6 py-8">
      {page === "rua" && <>
        <h1 className="mb-2 text-2xl">Previsão por rua</h1>
        <p className="mb-6 text-sm text-slate-400">Envie uma foto (opcional) e informe a localização para gerar um relatório.</p>
        <UploadFile canCalculate onCalculate={({ imagem: photo, rua: street }, locationNotice, statusAnalysis, statusResult) => {
          const address = [street].map((value) => value.trim()).filter(Boolean).join(", ");
          if (!address) {
            setError("Informe a rua.");
            return;
          }
          if (address.length > 255) {
            setError("O endereço deve ter no máximo 255 caracteres.");
            return;
          }
          if (photo && photo.size > 5 * 1024 * 1024) {
            setError("Envie uma imagem de até 5 MB.");
            return;
          }
          setDraft({ address, file: photo, statusAnalysis, statusResult, locationNotice });
          setShowReport(true);
          setError("");
        }} />
      </>}
      {(page === "login" || page === "cadastro") && <AuthForm mode={page} busy={busy} onSwitch={() => navigate(page === "login" ? "cadastro" : "login")}
        onSubmit={async (name, email, password) => {
          setBusy(true); setError("");
          try {
            if (page === "cadastro") {
              await request("/auth/register", { method: "POST", body: JSON.stringify({ name, email, password }) });
              navigate("login"); setNotice("Cadastro realizado. Faça login.");
            } else {
              const result = await request<{ token: string; user: User }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
              sessionStorage.setItem("sessionToken", result.token);
              setToken(result.token); setUser(result.user);
              if (draft) { navigate("rua"); setShowReport(true); }
              else navigate("historico");
            }
          } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível concluir a operação."); }
          finally { setBusy(false); }
        }} />}
      {page === "historico" && (sessionLoading ? <p>Validando sessão...</p> : user && token
        ? <History token={token} />
        : <div className={panel}><h1 className="text-xl">Histórico</h1><p className="my-4 text-slate-400">Faça login para acessar seus relatórios.</p><button className={button} onClick={() => navigate("login")}>Entrar</button></div>)}
    </main>}
    {showReport && draft && page === "rua" && <PhotoReportModal
      forecast={demoForecast(draft.address)}
      location={{ imagem: draft.file, rua: draft.address }}
      statusAnalysis={draft.statusAnalysis}
      locationNotice={draft.locationNotice}
      demoNotice={!draft.statusAnalysis ? "Exemplo fictício: a foto não foi analisada e esta previsão não utiliza dados meteorológicos. Não use este resultado para decisões de segurança." : undefined}
      saving={busy || sessionLoading}
      saveError={error}
      onSave={() => saveReport(draft)}
      onHistory={() => navigate("historico")}
      onNewReport={() => setShowReport(false)}
      onClose={() => setShowReport(false)}
    />}
  </div>;
}

function AuthForm({ mode, busy, onSwitch, onSubmit }: { mode: "login" | "cadastro"; busy: boolean; onSwitch: () => void; onSubmit: (name: string, email: string, password: string) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return <form className={`${panel} mx-auto max-w-md space-y-4`} onSubmit={(e) => { e.preventDefault(); onSubmit(name, email, password); }}>
    <h1 className="text-2xl">{mode === "login" ? "Login" : "Cadastro"}</h1>
    {mode === "cadastro" && <label className="block text-sm">Nome<input required maxLength={120} className={`${input} mt-2`} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>}
    <label className="block text-sm">E-mail<input required type="email" maxLength={254} className={`${input} mt-2`} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
    <label className="block text-sm">Senha<input required minLength={mode === "cadastro" ? 8 : 1} maxLength={128} type="password" className={`${input} mt-2`} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "cadastro" ? "new-password" : "current-password"} /></label>
    {mode === "cadastro" && <p className="text-xs text-slate-400">A senha deve ter pelo menos 8 caracteres.</p>}
    <button className={button} disabled={busy}>{busy ? "Aguarde..." : mode === "login" ? "Entrar" : "Cadastrar"}</button>
    <button type="button" onClick={onSwitch} className="block text-sm text-slate-400 underline">{mode === "login" ? "Faça seu cadastro" : "Já tenho uma conta"}</button>
  </form>;
}

function History({ token }: { token: string }) {
  const [reports, setReports] = useState<Report[]>([]);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    request<Report[]>("/reports", {}, token).then((data) => { if (active) setReports(data); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Falha ao carregar histórico."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);
  async function remove(id: number) {
    if (!window.confirm("Excluir este relatório e sua imagem?")) return;
    try { await request(`/reports/${id}`, { method: "DELETE" }, token); setReports((items) => items.filter((item) => item.id !== id)); }
    catch (err) { setError(err instanceof Error ? err.message : "Falha ao excluir relatório."); }
  }
  return <section><h1 className="text-2xl">Histórico</h1><p className="mt-2 text-sm text-slate-400">Seus últimos 100 relatórios salvos.</p>
    {error && <p role="alert" className="mt-4 text-red-300">{error}</p>}
    {loading ? <p className="mt-4">Carregando...</p> : reports.length === 0 ? <p className="mt-4 text-slate-400">Nenhum relatório salvo.</p> :
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{reports.map((report) =>
        <article className={panel} key={report.id}>
          <ReportImage id={report.id} token={token} />
          <h2 className="mt-3 font-semibold">{reportLocation(report)}</h2>
          <p className="text-sm text-slate-400">{new Date(report.created_at).toLocaleString("pt-BR")}</p>
          <p className="mt-2 text-sm">{report.status_result
            ? parseStatusAlagamentoResponse(report.status_result)?.status ?? "Classificação indisponível"
            : "Relatório antigo"}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className={button} onClick={() => setSelectedReport(report)}>Ver / exportar relatório</button>
            <button className={button} onClick={() => remove(report.id)}>Excluir</button>
          </div>
        </article>)}</div>}
    {selectedReport && <HistoryReport report={selectedReport} token={token} onClose={() => setSelectedReport(null)} />}
  </section>;
}

function reportLocation(report: Report): string {
  if (report.address) return report.address;
  const analysis = report.status_result && parseStatusAlagamentoResponse(report.status_result);
  const search = analysis?.criterio_busca;
  if (search?.rua) return search.rua;
  if (search?.lat !== undefined && search.long !== undefined) return `${search.lat}, ${search.long}`;
  return "Localização não informada";
}

function HistoryReport({ report, token, onClose }: { report: Report; token: string; onClose: () => void }) {
  const { url, error, loading } = useReportImage(report.id, token);
  const [printError, setPrintError] = useState("");
  const analysis = report.status_result && parseStatusAlagamentoResponse(report.status_result);
  const originalTitle = useRef<string | null>(null);
  useEffect(() => {
    const restoreTitle = () => {
      if (originalTitle.current !== null) {
        document.title = originalTitle.current;
        originalTitle.current = null;
      }
    };
    window.addEventListener("afterprint", restoreTitle);
    return () => {
      window.removeEventListener("afterprint", restoreTitle);
      restoreTitle();
    };
  }, []);
  async function printReport() {
    try {
      const images = document.querySelectorAll<HTMLImageElement>("#history-report-dialog img");
      await Promise.all(Array.from(images, (image) => image.decode()));
      setPrintError("");
      originalTitle.current ??= document.title;
      document.title = reportFilename(reportLocation(report), analysis?.data_hora_consulta, report.created_at);
      window.print();
    } catch {
      if (originalTitle.current !== null) {
        document.title = originalTitle.current;
        originalTitle.current = null;
      }
      setPrintError("Não foi possível preparar o relatório para impressão.");
    }
  }
  return <div role="dialog" aria-modal="true" aria-labelledby="history-report-title" className="print-report fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
    <div id="history-report-dialog" className={`${panel} max-h-full w-full max-w-4xl overflow-y-auto`}>
      <h2 id="history-report-title" className="mb-4 text-2xl">Relatório de alagamento</h2>
      <p className="mb-4 text-sm text-slate-400">Salvo em: {new Date(report.created_at).toLocaleString("pt-BR")}</p>
      {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}
      {analysis ? <StatusReportDetails analysis={analysis} location={reportLocation(report)}
        photoName={url ? "Imagem enviada" : "Imagem não disponível"} photoUrl={url || null} showPhoto={Boolean(url)} /> :
        <div className="space-y-3">
          <p className="text-amber-300">{report.status_result
            ? "Não foi possível exibir o resumo deste resultado. Consulte a resposta completa abaixo."
            : "Relatório antigo sem a resposta completa da consulta. Seus valores podem ser demonstrativos."}</p>
          {report.address && <p>Endereço: {report.address}</p>}
          {report.region && <p>Região: {report.region}</p>}
          {report.probability !== null && <p>Probabilidade registrada: {Math.round(Number(report.probability) * 100)}%</p>}
          {url && <img src={url} alt="Imagem enviada para o relatório" className="max-h-64 max-w-full rounded-lg object-contain" />}
        </div>}
      {report.status_result && <details className="mt-4 rounded-lg border border-white/10 p-4">
        <summary className="cursor-pointer text-sm">Ver resposta completa da consulta</summary>
        <pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-words text-xs text-slate-300">{JSON.stringify(report.status_result, null, 2)}</pre>
      </details>}
      {printError && <p role="alert" className="mt-3 text-sm text-red-300">{printError}</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        <button className={button} disabled={loading || Boolean(error)} onClick={printReport}>Imprimir / salvar PDF</button>
        <button className={button} onClick={onClose}>Fechar</button>
      </div>
    </div>
  </div>;
}

function useReportImage(id: number, token: string) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    setUrl("");
    setError("");
    setLoading(true);
    fetch(`${API.replace(/\/$/, "")}/reports/${id}/image`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => { if (response.status === 404) return null; if (!response.ok) throw new Error("Não foi possível carregar a imagem."); return response.blob(); })
      .then((blob) => { if (active && blob) { objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); } })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Erro ao carregar imagem."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [id, token]);
  return { url, error, loading };
}

function ReportImage({ id, token }: { id: number; token: string }) {
  const { url, error, loading } = useReportImage(id, token);
  return error ? <p role="alert" className="text-sm text-red-300">{error}</p> :
    loading ? <p className="text-sm text-slate-400">Carregando imagem...</p> :
    url ? <img src={url} alt="Imagem enviada para o relatório" className="h-40 w-full rounded-lg object-cover" /> :
    <p className="text-sm text-slate-400">Sem imagem salva.</p>;
}
