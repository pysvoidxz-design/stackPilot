const PTAX_BASE = 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata';
const REFRESH_INTERVAL_MS = 60_000;
const STORAGE_KEY = 'ptax-brasil:last-response:v1';
const byId = (id) => document.getElementById(id);
const ui = {
  buy: byId('buy-rate'),
  sell: byId('sell-rate'),
  hero: byId('hero-rate'),
  heroDate: byId('hero-date'),
  buyMove: byId('buy-move'),
  sellMove: byId('sell-move'),
  sync: byId('sync-status'),
  footer: byId('footer-status'),
  error: byId('error-banner'),
  period: byId('period-select'),
  rows: byId('quotes-body'),
  count: byId('record-count'),
  close: byId('period-close'),
  change: byId('period-change'),
  axisStart: byId('axis-start'),
  axisEnd: byId('axis-end'),
  amount: byId('brl-input'),
  usd: byId('usd-result'),
  canvas: byId('live-chart'),
  tooltip: byId('chart-tooltip'),
  refresh: byId('refresh-button')
};

let records = [];
let chartPoints = [];
let activeRequest;
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
const dateOnly = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeZone: 'UTC' });

function formatDate(value, withTime = false) {
  const source = String(value ?? '');
  const parsed = new Date(source.replace(' ', 'T') + (source.includes('Z') ? '' : 'Z'));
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
  const params = new URLSearchParams({
    '@dataInicial': `'${ptaxDate(start)}'`,
    '@dataFinalCotacao': `'${ptaxDate(end)}'`,
    '$format': 'json',
    '$top': '1000'
  });
  return `${PTAX_BASE}/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)?${params}`;
}

async function getJson(url, signal) {
  const response = await fetch(url, {
    signal,
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  });
  if (!response.ok) throw new Error(`O serviço respondeu com HTTP ${response.status}.`);
  const payload = await response.json();
  if (!payload || !Array.isArray(payload.value)) {
    throw new Error('A resposta não contém uma série de cotações válida.');
  }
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
  const initial = Number(first);
  const final = Number(last);
  if (!Number.isFinite(initial) || !Number.isFinite(final) || initial === 0) return 'Sem comparação';
  const change = ((final - initial) / initial) * 100;
  return `${change >= 0 ? '▲' : '▼'} ${Math.abs(change).toFixed(2).replace('.', ',')}%`;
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
  if (ui.footer) {
    ui.footer.textContent = `Consulta realizada às ${new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short' }).format(new Date())}`;
  }

  if (records.length > 1) {
    const prior = records.at(-2);
    ui.buyMove.textContent = percentage(prior.cotacaoCompra, latest.cotacaoCompra);
    ui.sellMove.textContent = percentage(prior.cotacaoVenda, latest.cotacaoVenda);
  } else {
    ui.buyMove.textContent = ui.sellMove.textContent = 'Primeiro boletim';
  }
  renderConversion();
}

function renderTable() {
  if (!ui.rows) return;
  if (ui.count) {
    ui.count.textContent = `${records.length} ${records.length === 1 ? 'boletim' : 'boletins'}`;
  }
  ui.rows.replaceChildren();

  if (!records.length) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 4;
    cell.className = 'empty-state';
    cell.textContent = 'Não há boletins neste intervalo.';
    row.append(cell);
    ui.rows.append(row);
    return;
  }

  [...records].reverse().slice(0, 150).forEach((record) => {
    const row = document.createElement('tr');
    const values = [
      formatDate(record.dataHoraCotacao, true),
      record.dataHoraCotacao,
      brl.format(Number(record.cotacaoCompra)),
      brl.format(Number(record.cotacaoVenda))
    ];
    values.forEach((value, index) => {
      const cell = document.createElement('td');
      cell.textContent = value;
      if (index === 1) {
        const tag = document.createElement('span');
        tag.className = 'bulletin-tag';
        tag.textContent = value;
        cell.replaceChildren(tag);
      }
      row.append(cell);
    });
    ui.rows.append(row);
  });
}

function drawChart() {
  const canvas = ui.canvas;
  if (!canvas) return;
  const width = canvas.clientWidth;
  if (width < 1) return;
  const height = width < 560 ? 230 : 290;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.style.height = `${height}px`;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);

  const validRecords = records.filter((record) => Number.isFinite(Number(record.cotacaoVenda)));
  if (!validRecords.length) {
    chartPoints = [];
    if (ui.close) ui.close.textContent = 'R$ —';
    if (ui.change) ui.change.textContent = 'Sem dados disponíveis';
    return;
  }

  const inset = { top: 20, right: 12, bottom: 18, left: 12 };
  const values = validRecords.map((record) => Number(record.cotacaoVenda));
  const low = Math.min(...values);
  const high = Math.max(...values);
  const spread = high - low || Math.max(Math.abs(high) * 0.002, 0.01);
  const min = low - spread * 0.16;
  const max = high + spread * 0.16;
  const plotWidth = width - inset.left - inset.right;
  const plotHeight = height - inset.top - inset.bottom;

  chartPoints = validRecords.map((record, index) => ({
    x: inset.left + (validRecords.length < 2 ? plotWidth / 2 : index * plotWidth / (validRecords.length - 1)),
    y: inset.top + (1 - (Number(record.cotacaoVenda) - min) / (max - min)) * plotHeight,
    record
  }));

  context.strokeStyle = '#e8eeea';
  context.lineWidth = 1;
  for (let line = 0; line < 5; line += 1) {
    const y = inset.top + (line * plotHeight) / 4;
    context.beginPath();
    context.moveTo(inset.left, y);
    context.lineTo(width - inset.right, y);
    context.stroke();
  }

  const area = context.createLinearGradient(0, inset.top, 0, height);
  area.addColorStop(0, 'rgba(20, 131, 98, .2)');
  area.addColorStop(1, 'rgba(20, 131, 98, .01)');
  context.beginPath();
  chartPoints.forEach((point, index) => {
    if (index) context.lineTo(point.x, point.y);
    else context.moveTo(point.x, point.y);
  });
  context.lineTo(chartPoints.at(-1).x, height - inset.bottom);
  context.lineTo(chartPoints[0].x, height - inset.bottom);
  context.closePath();
  context.fillStyle = area;
  context.fill();

  context.beginPath();
  chartPoints.forEach((point, index) => {
    if (index) context.lineTo(point.x, point.y);
    else context.moveTo(point.x, point.y);
  });
  context.strokeStyle = '#148362';
  context.lineWidth = 2.4;
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.stroke();

  const last = chartPoints.at(-1);
  context.beginPath();
  context.arc(last.x, last.y, 4, 0, Math.PI * 2);
  context.fillStyle = '#fff';
  context.fill();
  context.strokeStyle = '#148362';
  context.lineWidth = 2.4;
  context.stroke();

  const firstRecord = validRecords[0];
  const lastRecord = validRecords.at(-1);
  if (ui.close) ui.close.textContent = brl.format(Number(lastRecord.cotacaoVenda));
  if (ui.axisStart) ui.axisStart.textContent = formatDate(firstRecord.dataHoraCotacao);
  if (ui.axisEnd) ui.axisEnd.textContent = formatDate(lastRecord.dataHoraCotacao);
  if (ui.change) {
    ui.change.textContent = percentage(firstRecord.cotacaoVenda, lastRecord.cotacaoVenda);
    ui.change.classList.toggle('negative', Number(lastRecord.cotacaoVenda) < Number(firstRecord.cotacaoVenda));
  }
}

function announcePoint(point) {
  if (!point || !ui.tooltip || !ui.canvas) return;
  const date = document.createElement('strong');
  date.textContent = formatDate(point.record.dataHoraCotacao, true);
  ui.tooltip.replaceChildren(date, document.createElement('br'), document.createTextNode(brl.format(Number(point.record.cotacaoVenda))));
  ui.tooltip.hidden = false;
  ui.tooltip.style.left = `${Math.max(58, Math.min(point.x, ui.canvas.clientWidth - 58))}px`;
  ui.tooltip.style.top = `${Math.max(4, point.y - 62)}px`;
}

function renderConversion() {
  if (!ui.amount || !ui.usd) return;
  const latest = latestQuote();
  const amount = Number(ui.amount.value);
  ui.usd.textContent = latest && Number.isFinite(amount) && amount >= 0
    ? usd.format(amount / Number(latest.cotacaoVenda))
    : 'US$ —';
}

function showCached(days) {
  try {
    const cached = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (cached?.days === days && Array.isArray(cached.payload?.value)) {
      records = cached.payload.value;
      renderSummary();
      renderTable();
      requestAnimationFrame(drawChart);
      ui.sync.textContent = 'Exibindo última consulta salva';
      return true;
    }
  } catch {}
  return false;
}

async function refresh({ manual = false } = {}) {
  const days = Number(ui.period?.value) || 30;
  activeRequest?.abort();
  activeRequest = new AbortController();
  if (manual && ui.refresh) ui.refresh.classList.add('is-loading');
  if (ui.sync) ui.sync.textContent = 'Consultando Banco Central…';

  try {
    const payload = await fetchQuotes(days, activeRequest.signal);
    records = payload.value
      .filter((record) => Number.isFinite(Number(record.cotacaoVenda)))
      .sort((a, b) => new Date(a.dataHoraCotacao) - new Date(b.dataHoraCotacao));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ days, payload: { value: records } }));
    } catch {}
    if (ui.error) ui.error.hidden = true;
    renderSummary();
    renderTable();
    requestAnimationFrame(drawChart);
  } catch (error) {
    if (error.name === 'AbortError') return;
    const hasOfflineData = showCached(days);
    if (ui.error) {
      ui.error.hidden = false;
      ui.error.textContent = hasOfflineData
        ? 'Não foi possível atualizar. Exibindo a última consulta salva; verifique a conexão.'
        : 'Não foi possível acessar a fonte PTAX. Verifique a conexão e tente atualizar novamente.';
    }
    if (ui.sync) ui.sync.textContent = hasOfflineData ? 'Modo sem conexão · dados salvos' : 'Falha ao consultar';
  } finally {
    if (ui.refresh) ui.refresh.classList.remove('is-loading');
  }
}

function initialize() {
  ui.period?.addEventListener('change', () => refresh());
  ui.refresh?.addEventListener('click', () => refresh({ manual: true }));
  ui.amount?.addEventListener('input', renderConversion);

  if (ui.canvas) {
    if ('ResizeObserver' in window) {
      new ResizeObserver(() => requestAnimationFrame(drawChart)).observe(ui.canvas.parentElement);
    } else {
      window.addEventListener('resize', () => requestAnimationFrame(drawChart), { passive: true });
    }

    ui.canvas.addEventListener('pointermove', (event) => {
      if (!chartPoints.length) return;
      const bounds = ui.canvas.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      const nearest = chartPoints.reduce((best, point) =>
        Math.abs(point.x - x) < Math.abs(best.x - x) ? point : best
      );
      announcePoint(nearest);
    }, { passive: true });
    ui.canvas.addEventListener('pointerleave', () => {
      if (ui.tooltip) ui.tooltip.hidden = true;
    });
    ui.canvas.addEventListener('keydown', (event) => {
      if (!chartPoints.length || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const current = Number(ui.canvas.dataset.point || chartPoints.length - 1);
      const next = event.key === 'Home' ? 0 : event.key === 'End'
        ? chartPoints.length - 1
        : Math.max(0, Math.min(chartPoints.length - 1, current + (event.key === 'ArrowRight' ? 1 : -1)));
      ui.canvas.dataset.point = String(next);
      announcePoint(chartPoints[next]);
    });
  }

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  refresh();
  window.setInterval(() => {
    if (!document.hidden) refresh();
  }, REFRESH_INTERVAL_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
}

document.addEventListener('DOMContentLoaded', initialize);
