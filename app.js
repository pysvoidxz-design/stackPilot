const PTAX_BASE = 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata';
const REFRESH_INTERVAL_MS = 60_000;

const byId = (id) => document.getElementById(id);
const view = {
  buy: byId('buy-rate'), sell: byId('sell-rate'), hero: byId('hero-rate'), heroDate: byId('hero-date'),
  buyMove: byId('buy-move'), sellMove: byId('sell-move'), sync: byId('sync-status'), footer: byId('footer-status'),
  error: byId('error-banner'), period: byId('period-select'), rows: byId('quotes-body'), count: byId('record-count'),
  close: byId('period-close'), change: byId('period-change'), axisStart: byId('axis-start'), axisEnd: byId('axis-end'),
  amount: byId('brl-input'), usd: byId('usd-result'), canvas: byId('live-chart'), tooltip: byId('chart-tooltip'), refresh: byId('refresh-button')
};
let records = [];
let chartPoints = [];
let activeRequest;
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dateTime = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
const dateOnly = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

function formatDate(value, includeTime = false) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return (includeTime ? dateTime : dateOnly).format(date).replace('.', '');
}

function ptaxDate(date) {
  return `${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}-${date.getUTCFullYear()}`;
}

function directPtaxUrl(days) {
  const end = new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - days);
  const query = new URLSearchParams({
    '@dataInicial': `'${ptaxDate(start)}'`,
    '@dataFinalCotacao': `'${ptaxDate(end)}'`,
    '$format': 'json',
    '$top': '1000'
  });
  return `${PTAX_BASE}/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)?${query}`;
}

async function requestJson(url, signal) {
  const response = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store', signal });
  if (!response.ok) throw new Error(`Resposta HTTP ${response.status}`);
  const payload = await response.json();
  if (!payload || !Array.isArray(payload.value)) throw new Error('Formato de dados PTAX não reconhecido');
  return payload;
}

async function fetchRecords(days, signal) {
  try {
    return await requestJson(`/api/quotes?days=${encodeURIComponent(days)}`, signal);
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    return requestJson(directPtaxUrl(days), signal);
  }
}

function latestRecord() {
  if (!records.length) return null;
  const timestamp = records.at(-1).dataHoraCotacao;
  return records.filter((record) => record.dataHoraCotacao === timestamp).at(-1);
}

function variation(first, last) {
  if (!Number.isFinite(Number(first)) || !Number.isFinite(Number(last)) || Number(first) === 0) return 'Sem referência anterior';
  const percent = ((Number(last) - Number(first)) / Number(first)) * 100;
  return `${percent >= 0 ? '▲' : '▼'} ${Math.abs(percent).toFixed(2).replace('.', ',')}%`;
}

function renderSummary() {
  const latest = latestRecord();
  if (!latest) {
    view.buy.textContent = view.sell.textContent = view.hero.textContent = 'Indisponível';
    view.sync.textContent = view.footer.textContent = 'Sem dados disponíveis';
    view.heroDate.textContent = 'Nenhum boletim retornado';
    view.buyMove.textContent = view.sellMove.textContent = 'Sem referência';
    renderConversion();
    return;
  }
  const date = formatDate(latest.dataHoraCotacao, true);
  view.buy.textContent = brl.format(latest.cotacaoCompra);
  view.sell.textContent = brl.format(latest.cotacaoVenda);
  view.hero.textContent = brl.format(latest.cotacaoVenda);
  view.heroDate.textContent = `Último boletim · ${date} UTC`;
  view.sync.textContent = `PTAX sincronizado · ${date}`;
  view.footer.textContent = `Sincronizado às ${new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date())}`;
  if (records.length > 1) {
    const previous = records.at(-2);
    view.buyMove.textContent = variation(previous.cotacaoCompra, latest.cotacaoCompra);
    view.sellMove.textContent = variation(previous.cotacaoVenda, latest.cotacaoVenda);
  } else {
    view.buyMove.textContent = view.sellMove.textContent = 'Primeiro registro';
  }
  renderConversion();
}

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[char]);
}

function renderTable() {
  view.count.textContent = `${records.length} ${records.length === 1 ? 'boletim' : 'boletins'}`;
  if (!records.length) {
    view.rows.innerHTML = '<tr><td colspan="4" class="loading-row">Nenhum boletim encontrado no período.</td></tr>';
    return;
  }
  view.rows.innerHTML = [...records].reverse().slice(0, 120).map((record) => `
    <tr><td>${formatDate(record.dataHoraCotacao, true)}</td>
    <td><span class="bulletin-tag">${escapeText(record.tipoBoletim || 'Fechamento')}</span></td>
    <td class="number">${brl.format(record.cotacaoCompra)}</td>
    <td class="number strong-number">${brl.format(record.cotacaoVenda)}</td></tr>`).join('');
}

function drawChart() {
  const canvas = view.canvas;
  const bounds = canvas.getBoundingClientRect();
  if (bounds.width < 1 || !records.length) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const height = bounds.width < 600 ? 250 : 310;
  canvas.width = Math.round(bounds.width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, bounds.width, height);
  const padding = { top: 24, right: 16, bottom: 22, left: 16 };
  const values = records.map((record) => Number(record.cotacaoVenda)).filter(Number.isFinite);
  if (!values.length) return;
  const low = Math.min(...values), high = Math.max(...values), spread = high - low || 0.01;
  const min = low - spread * 0.2, max = high + spread * 0.2;
  const plotWidth = bounds.width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  chartPoints = records.map((record, index) => ({
    x: padding.left + (records.length === 1 ? plotWidth / 2 : index * plotWidth / (records.length - 1)),
    y: padding.top + (1 - (Number(record.cotacaoVenda) - min) / (max - min)) * plotHeight,
    record
  }));
  context.strokeStyle = '#e6ece8'; context.lineWidth = 1;
  for (let index = 0; index < 5; index += 1) {
    const y = padding.top + index * plotHeight / 4;
    context.beginPath(); context.moveTo(padding.left, y); context.lineTo(bounds.width - padding.right, y); context.stroke();
  }
  const fill = context.createLinearGradient(0, padding.top, 0, height);
  fill.addColorStop(0, 'rgba(28, 147, 112, 0.24)'); fill.addColorStop(1, 'rgba(28, 147, 112, 0.015)');
  context.beginPath(); chartPoints.forEach((point, index) => index ? context.lineTo(point.x, point.y) : context.moveTo(point.x, point.y));
  context.lineTo(chartPoints.at(-1).x, height - padding.bottom); context.lineTo(chartPoints[0].x, height - padding.bottom);
  context.closePath(); context.fillStyle = fill; context.fill();
  context.beginPath(); chartPoints.forEach((point, index) => index ? context.lineTo(point.x, point.y) : context.moveTo(point.x, point.y));
  context.strokeStyle = '#16845f'; context.lineWidth = 2.6; context.lineJoin = 'round'; context.lineCap = 'round'; context.stroke();
  const latest = chartPoints.at(-1);
  context.beginPath(); context.arc(latest.x, latest.y, 5, 0, Math.PI * 2);
  context.fillStyle = '#fff'; context.fill(); context.strokeStyle = '#16845f'; context.lineWidth = 2.5; context.stroke();
  const firstRecord = records[0], lastRecord = records.at(-1);
  view.close.textContent = brl.format(lastRecord.cotacaoVenda);
  view.axisStart.textContent = formatDate(firstRecord.dataHoraCotacao);
  view.axisEnd.textContent = formatDate(lastRecord.dataHoraCotacao);
  view.change.textContent = variation(firstRecord.cotacaoVenda, lastRecord.cotacaoVenda);
  view.change.classList.toggle('negative', Number(lastRecord.cotacaoVenda) < Number(firstRecord.cotacaoVenda));
}

function renderConversion() {
  const latest = latestRecord();
  const amount = Number(view.amount.value);
  view.usd.textContent = latest && amount >= 0 ? usd.format(amount / Number(latest.cotacaoVenda)) : 'US$ —';
}

async function refresh({ manual = false } = {}) {
  const days = Number(view.period.value) || 30;
  if (activeRequest) activeRequest.abort();
  activeRequest = new AbortController();
  if (manual) view.refresh.classList.add('rotating');
  view.sync.textContent = 'Sincronizando com o PTAX…';
  try {
    const payload = await fetchRecords(days, activeRequest.signal);
    records = payload.value.sort((a, b) => new Date(a.dataHoraCotacao) - new Date(b.dataHoraCotacao));
    view.error.hidden = true;
    renderSummary(); renderTable(); requestAnimationFrame(drawChart);
  } catch (error) {
    if (error.name === 'AbortError') return;
    view.error.hidden = false;
    view.error.textContent = `Consulta ao Banco Central indisponível. ${error instanceof Error ? error.message : 'Tente novamente.'}`;
    view.sync.textContent = 'Falha na sincronização';
  } finally {
    view.refresh.classList.remove('rotating');
  }
}

function initialize() {
  view.period.addEventListener('change', () => refresh());
  view.refresh.addEventListener('click', () => refresh({ manual: true }));
  view.amount.addEventListener('input', renderConversion);
  window.addEventListener('resize', () => requestAnimationFrame(drawChart));
  view.canvas.addEventListener('mousemove', (event) => {
    if (!chartPoints.length) return;
    const bounds = view.canvas.getBoundingClientRect();
    const mouseX = event.clientX - bounds.left;
    const nearest = chartPoints.reduce((selected, point) => Math.abs(point.x - mouseX) < Math.abs(selected.x - mouseX) ? point : selected);
    view.tooltip.innerHTML = `<strong>${formatDate(nearest.record.dataHoraCotacao, true)}</strong><br>${brl.format(nearest.record.cotacaoVenda)}`;
    view.tooltip.hidden = false;
    view.tooltip.style.left = `${Math.min(Math.max(nearest.x, 65), bounds.width - 65)}px`;
    view.tooltip.style.top = `${Math.max(nearest.y - 68, 4)}px`;
  });
  view.canvas.addEventListener('mouseleave', () => { view.tooltip.hidden = true; });
  refresh();
  window.setInterval(() => { if (!document.hidden) refresh(); }, REFRESH_INTERVAL_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
}

document.addEventListener('DOMContentLoaded', initialize);
