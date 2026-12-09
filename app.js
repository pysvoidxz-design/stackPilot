const PTAX_BASE = 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata';
const REFRESH_INTERVAL = 60_000;
const STORAGE_KEY = 'ptax-brasil:last-response:v1';
const byId = (id) => document.getElementById(id);
const ui = {
  buy: byId('buy-rate'), sell: byId('sell-rate'), hero: byId('hero-rate'), heroDate: byId('hero-date'),
  buyMove: byId('buy-move'), sellMove: byId('sell-move'), sync: byId('sync-status'), footer: byId('footer-status'),
  error: byId('error-banner'), period: byId('period-select'), rows: byId('quotes-body'), count: byId('record-count'),
  close: byId('period-close'), change: byId('period-change'), axisStart: byId('axis-start'), axisEnd: byId('axis-end'),
  amount: byId('brl-input'), usd: byId('usd-result'), canvas: byId('live-chart'), tooltip: byId('chart-tooltip'), refresh: byId('refresh-button')
};
let records = [];
let chartPoints = [];
let activeRequest;
let resizeObserver;
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
const dateOnly = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeZone: 'UTC' });

function formatDate(value, withTime = false) {
  const parsed = new Date(String(value).replace(' ', 'T') + (String(value).includes('Z') ? '' : 'Z'));
  if (Number.isNaN(parsed.getTime())) return 'Data indisponível';
  return (withTime ? dateTime : dateOnly).format(parsed);
}

function ptaxDate(date) {
  return `${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}-${date.getUTCFullYear()}`;
}

function directUrl(days) {
  const end = new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - days);
  const params = new URLSearchParams({ '@dataInicial': `'${ptaxDate(start)}'`, '@dataFinalCotacao': `'${ptaxDate(end)}'`, '$format': 'json', '$top': '1000' });
  return `${PTAX_BASE}/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)?${params}`;
}

async function getJson(url, signal) {
  const response = await fetch(url, { signal, cache: 'no-store', headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`O serviço respondeu com HTTP ${response.status}.`);
  const payload = await response.json();
  if (!payload || !Array.isArray(payload.value)) throw new Error('A resposta não contém uma série de cotações válida.');
  return payload;
}

async function fetchQuotes(days, signal) {
  try {
    return await getJson(`/api/quotes?days=${encodeURIComponent(days)}`, signal);
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    return getJson(directUrl(days), signal);
  }
}

function latestQuote() {
  if (!records.length) return null;
  const timestamp = records.at(-1).dataHoraCotacao;
  return records.filter((record) => record.dataHoraCotacao === timestamp).at(-1);
}

function percentage(first, last) {
  const initial = Number(first), final = Number(last);
  if (!Number.isFinite(initial) || !Number.isFinite(final) || initial === 0) return 'Sem comparação';
  const change = (final - initial) / initial * 100;
  return `${change >= 0 ? '▲' : '▼'} ${Math.abs(change).toFixed(2).replace('.', ',')}%`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function renderSummary() {
  const latest = latestQuote();
  if (!latest) {
    ui.buy.textContent = ui.sell.textContent = ui.hero.textContent = 'Indisponível';
    ui.heroDate.textContent = 'Nenhum boletim retornado';
    ui.buyMove.textContent = ui.sellMove.textContent = 'Sem comparação';
    ui.sync.textContent = 'Sem dados disponíveis';
    renderConversion();
    return;
  }
  const stamp = formatDate(latest.dataHoraCotacao, true);
  ui.buy.textContent = brl.format(Number(latest.cotacaoCompra));
  ui.sell.textContent = brl.format(Number(latest.cotacaoVenda));
  ui.hero.textContent = brl.format(Number(latest.cotacaoVenda));
  ui.heroDate.textContent = `Último boletim · ${stamp} UTC`;
  ui.sync.textContent = `Atualizado · ${stamp} UTC`;
  ui.footer.textContent = `Consulta realizada às ${new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short' }).format(new Date())}`;
  if (records.length > 1) {
    const prior = records.at(-2);
    ui.buyMove.textContent = percentage(prior.cotacaoCompra, latest.cotacaoCompra);
    ui.sellMove.textContent = percentage(prior.cotacaoVenda, latest.cotacaoVenda);
  } else ui.buyMove.textContent = ui.sellMove.textContent = 'Primeiro boletim';
  renderConversion();
}

function renderTable() {
  ui.count.textContent = `${records.length} ${records.length === 1 ? 'boletim' : 'boletins'}`;
  if (!records.length) {
    ui.rows.innerHTML = '<tr><td colspan="4" class="empty-state">Não há boletins neste intervalo.</td></tr>';
    return;
  }
  ui.rows.innerHTML = [...records].reverse().slice(0, 150).map((record) => `<tr><td>${escapeHtml(formatDate(record.dataHoraCotacao, true))}</td><td><span class="bulletin-tag">${escapeHtml(record.tipoBoletim || 'Não informado')}</span></td><td class="numeric">${brl.format(Number(record.cotacaoCompra))}</td><td class="numeric emphasized">${brl.format(Number(record.cotacaoVenda))}</td></tr>`).join('');
}

function drawChart() {
  const canvas = ui.canvas;
  const width = canvas.clientWidth;
  if (width < 1 || !records.length) return;
  const height = width < 560 ? 230 : 290;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.style.height = `${height}px`;
  const context = canvas.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  const inset = { top: 20, right: 12, bottom: 18, left: 12 };
  const values = records.map((record) => Number(record.cotacaoVenda)).filter(Number.isFinite);
  if (!values.length) return;
  const low = Math.min(...values), high = Math.max(...values), spread = high - low || Math.max(Math.abs(high) * .002, .01);
  const min = low - spread * .16, max = high + spread * .16;
  const plotWidth = width - inset.left - inset.right, plotHeight = height - inset.top - inset.bottom;
  chartPoints = records.map((record, index) => ({
    x: inset.left + (records.length < 2 ? plotWidth / 2 : index * plotWidth / (records.length - 1)),
    y: inset.top + (1 - (Number(record.cotacaoVenda) - min) / (max - min)) * plotHeight,
    record
  }));
  context.strokeStyle = '#e8eeea'; context.lineWidth = 1;
  for (let line = 0; line < 5; line += 1) {
    const y = inset.top + line * plotHeight / 4;
    context.beginPath(); context.moveTo(inset.left, y); context.lineTo(width - inset.right, y); context.stroke();
  }
  const area = context.createLinearGradient(0, inset.top, 0, height);
  area.addColorStop(0, 'rgba(20, 131, 98, .2)'); area.addColorStop(1, 'rgba(20, 131, 98, .01)');
  context.beginPath(); chartPoints.forEach((point, index) => index ? context.lineTo(point.x, point.y) : context.moveTo(point.x, point.y));
  context.lineTo(chartPoints.at(-1).x, height - inset.bottom); context.lineTo(chartPoints[0].x, height - inset.bottom);
  context.closePath(); context.fillStyle = area; context.fill();
  context.beginPath(); chartPoints.forEach((point, index) => index ? context.lineTo(point.x, point.y) : context.moveTo(point.x, point.y));
  context.strokeStyle = '#148362'; context.lineWidth = 2.4; context.lineJoin = 'round'; context.lineCap = 'round'; context.stroke();
  const last = chartPoints.at(-1);
  context.beginPath(); context.arc(last.x, last.y, 4, 0, Math.PI * 2); context.fillStyle = '#fff'; context.fill(); context.strokeStyle = '#148362'; context.lineWidth = 2.4; context.stroke();
  const firstRecord = records[0], lastRecord = records.at(-1);
  ui.close.textContent = brl.format(Number(lastRecord.cotacaoVenda));
  ui.axisStart.textContent = formatDate(firstRecord.dataHoraCotacao);
  ui.axisEnd.textContent = formatDate(lastRecord.dataHoraCotacao);
  ui.change.textContent = percentage(firstRecord.cotacaoVenda, lastRecord.cotacaoVenda);
  ui.change.classList.toggle('negative', Number(lastRecord.cotacaoVenda) < Number(firstRecord.cotacaoVenda));
}

function announcePoint(point) {
  if (!point) return;
  ui.tooltip.innerHTML = `<strong>${escapeHtml(formatDate(point.record.dataHoraCotacao, true))}</strong><br>${brl.format(Number(point.record.cotacaoVenda))}`;
  ui.tooltip.hidden = false;
  ui.tooltip.style.left = `${Math.max(58, Math.min(point.x, ui.canvas.clientWidth - 58))}px`;
  ui.tooltip.style.top = `${Math.max(4, point.y - 62)}px`;
}

function renderConversion() {
  const latest = latestQuote(), amount = Number(ui.amount.value);
  ui.usd.textContent = latest && Number.isFinite(amount) && amount >= 0 ? usd.format(amount / Number(latest.cotacaoVenda)) : 'US$ —';
}

function showCached(days) {
  try {
    const cached = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (cached?.days === days && Array.isArray(cached.payload?.value)) {
      records = cached.payload.value;
      renderSummary(); renderTable(); requestAnimationFrame(drawChart);
      ui.sync.textContent = 'Exibindo última consulta salva';
      return true;
    }
  } catch { /* armazenamento local indisponível ou inválido */ }
  return false;
}

async function refresh({ manual = false } = {}) {
  const days = Number(ui.period.value) || 30;
  activeRequest?.abort();
  activeRequest = new AbortController();
  if (manual) ui.refresh.classList.add('is-loading');
  ui.sync.textContent = 'Consultando Banco Central…';
  try {
    const payload = await fetchQuotes(days, activeRequest.signal);
    records = payload.value.filter((record) => Number.isFinite(Number(record.cotacaoVenda)))
      .sort((a, b) => new Date(a.dataHoraCotacao) - new Date(b.dataHoraCotacao));
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ days, payload: { value: records } })); } catch { /* modo privado ou quota cheia */ }
    ui.error.hidden = true;
    renderSummary(); renderTable(); requestAnimationFrame(drawChart);
  } catch (error) {
    if (error.name === 'AbortError') return;
    const hasOfflineData = showCached(days);
    ui.error.hidden = false;
    ui.error.textContent = hasOfflineData
      ? 'Não foi possível atualizar. Exibindo a última consulta salva; verifique a conexão.'
      : 'Não foi possível acessar a fonte PTAX. Verifique a conexão e tente atualizar novamente.';
    ui.sync.textContent = hasOfflineData ? 'Modo sem conexão · dados salvos' : 'Falha ao consultar';
  } finally {
    ui.refresh.classList.remove('is-loading');
  }
}

function initialize() {
  ui.period.addEventListener('change', () => refresh());
  ui.refresh.addEventListener('click', () => refresh({ manual: true }));
  ui.amount.addEventListener('input', renderConversion);
  if ('ResizeObserver' in window) {
    resizeObserver = new ResizeObserver(() => requestAnimationFrame(drawChart));
    resizeObserver.observe(ui.canvas.parentElement);
  } else window.addEventListener('resize', () => requestAnimationFrame(drawChart), { passive: true });
  const inspect = (event) => {
    if (!chartPoints.length) return;
    const bounds = ui.canvas.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const nearest = chartPoints.reduce((best, point) => Math.abs(point.x - x) < Math.abs(best.x - x) ? point : best);
    announcePoint(nearest);
  };
  ui.canvas.addEventListener('pointermove', inspect, { passive: true });
  ui.canvas.addEventListener('pointerleave', () => { ui.tooltip.hidden = true; });
  ui.canvas.addEventListener('keydown', (event) => {
    if (!chartPoints.length || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const current = Number(ui.canvas.dataset.point || chartPoints.length - 1);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? chartPoints.length - 1 : Math.max(0, Math.min(chartPoints.length - 1, current + (event.key === 'ArrowRight' ? 1 : -1)));
    ui.canvas.dataset.point = String(next);
    announcePoint(chartPoints[next]);
  });
  try { if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {}); } catch { /* contexto sem suporte a PWA */ }
  refresh();
  window.setInterval(() => { if (!document.hidden) refresh(); }, REFRESH_INTERVAL);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
}

document.addEventListener('DOMContentLoaded', initialize);
