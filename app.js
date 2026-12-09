const PTAX_BASE = 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata';

const $ = (selector) => document.querySelector(selector);
const ui = {
  buy: $('#buy-value'), sell: $('#sell-value'), buyChange: $('#buy-change'), sellChange: $('#sell-change'),
  referenceDate: $('#reference-date'), publishedLabel: $('#published-label'), status: $('#connection-status'),
  error: $('#error-banner'), period: $('#period-select'), rows: $('#quotes-body'), count: $('#results-count'),
  periodValue: $('#period-value'), periodChange: $('#period-change'), start: $('#range-start'), end: $('#range-end'),
  amount: $('#brl-input'), result: $('#usd-result'), canvas: $('#history-chart'), tooltip: $('#chart-tooltip'),
  refresh: $('#refresh-button')
};

let records = [];
let chartPoints = [];
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaNaN(date.getTime()) ? '—' : dateFormat.format(date).replace('.', '');
}

function ptaxDate(date) {
  return `${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}-${date.getUTCFullYear()}`;
}

function buildEndpoint(days) {
  const finalDate = new Date();
  const initialDate = new Date(finalDate);
  initialDate.setUTCDate(initialDate.getUTCDate() - days);
  const query = new URLSearchParams({
    '@dataInicial': `'${ptaxDate(initialDate)}'`,
    '@dataFinalCotacao': `'${ptaxDate(finalDate)}'`,
    '$format': 'json'
  });
  return `${PTAX_BASE}/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)?${query}`;
}

async function loadRecords(days) {
  const response = await fetch(buildEndpoint(days), { headers: { Accept: 'application/json' }, cache: 'no-store' });
  if (!response.ok) throw new Error(`Resposta HTTP ${response.status}`);
  const payload = await response.json();
  if (!Array.isArray(payload.value)) throw new Error('Estrutura da resposta não reconhecida');
  return payload.value.sort((a, b) => new Date(a.dataHoraCotacao) - new Date(b.dataHoraCotacao));
}

function uniqueLatestRecord() {
  if (!records.length) return null;
  const latestTimestamp = records.at(-1).dataHoraCotacao;
  return records.filter((record) => record.dataHoraCotacao === latestTimestamp).at(-1);
}

function formatSignedPercentage(previous, current) {
  if (!previous) return 'Sem comparação anterior';
  const percentage = ((current - previous) / previous) * 100;
  return `${percentage >= 0 ? '▲' : '▼'} ${Math.abs(percentage).toFixed(2).replace('.', ',')}% no período`;
}

function renderSummary() {
  const latest = uniqueLatestRecord();
  if (!latest) {
    ui.buy.textContent = ui.sell.textContent = 'Indisponível';
    ui.status.textContent = 'Dados indisponíveis';
    ui.publishedLabel.textContent = 'Último boletim';
    ui.referenceDate.textContent = 'Sem registro';
    return;
  }

  const timestamp = formatDate(latest.dataHoraCotacao);
  ui.buy.textContent = brl.format(latest.cotacaoCompra);
  ui.sell.textContent = brl.format(latest.cotacaoVenda);
  ui.referenceDate.textContent = timestamp;
  ui.publishedLabel.textContent = 'Referência da cotação';
  ui.status.textContent = `PTAX sincronizado · ${timestamp}`;

  if (records.length > 1) {
    const prior = records.at(-2);
    ui.buyChange.textContent = formatSignedPercentage(prior.cotacaoCompra, latest.cotacaoCompra);
    ui.sellChange.textContent = formatSignedPercentage(prior.cotacaoVenda, latest.cotacaoVenda);
  } else {
    ui.buyChange.textContent = ui.sellChange.textContent = 'Primeiro registro do período';
  }
  renderConversion();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function renderTable() {
  ui.count.textContent = `${records.length} ${records.length === 1 ? 'registro' : 'registros'}`;
  if (!records.length) {
    ui.rows.innerHTML = '<tr><td colspan="4" class="loading-row">Nenhum boletim encontrado.</td></tr>';
    return;
  }

  ui.rows.innerHTML = [...records].reverse().slice(0, 60).map((record) => `
    <tr>
      <td>${formatDate(record.dataHoraCotacao)}</td>
      <td><span class="bulletin-tag">${escapeHtml(record.tipoBoletim || 'Fechamento')}</span></td>
      <td class="align-right">${brl.format(record.cotacaoCompra)}</td>
      <td class="align-right strong-value">${brl.format(record.cotacaoVenda)}</td>
    </tr>`).join('');
}

function drawChart() {
  const canvas = ui.canvas;
  const bounds = canvas.getBoundingClientRect();
  if (bounds.width < 1 || !records.length) return;

  const ratio = window.devicePixelRatio || 1;
  const height = 255;
  canvas.width = Math.round(bounds.width * ratio);
  canvas.height = height * ratio;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  const width = bounds.width;
  const padding = { top: 18, right: 12, bottom: 18, left: 12 };
  const values = records.map((record) => Number(record.cotacaoVenda)).filter(Number.isFinite);
  if (!values.length) return;

  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const spread = maximum - minimum || 0.01;
  const lower = minimum - spread * 0.18;
  const upper = maximum + spread * 0.18;

  chartPoints = records.map((record, index) => ({
    x: padding.left + (records.length === 1 ? (width - padding.left - padding.right) / 2 : index * (width - padding.left - padding.right) / (records.length - 1)),
    y: padding.top + (1 - (Number(record.cotacaoVenda) - lower) / (upper - lower)) * (height - padding.top - padding.bottom),
    record
  }));

  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = '#e7ede9';
  ctx.lineWidth = 1;
  for (let line = 0; line < 5; line += 1) {
    const y = padding.top + line * (height - padding.top - padding.bottom) / 4;
    ctx.beginPath(); ctx.moveTo(padding.left, y); ctx.lineTo(width - padding.right, y); ctx.stroke();
  }

  const gradient = ctx.createLinearGradient(0, padding.top, 0, height);
  gradient.addColorStop(0, 'rgba(31, 125, 91, 0.18)');
  gradient.addColorStop(1, 'rgba(31, 125, 91, 0)');
  ctx.beginPath();
  chartPoints.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
  ctx.lineTo(chartPoints.at(-1).x, height - padding.bottom);
  ctx.lineTo(chartPoints[0].x, height - padding.bottom);
  ctx.closePath(); ctx.fillStyle = gradient; ctx.fill();

  ctx.beginPath();
  chartPoints.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
  ctx.strokeStyle = '#1f7d5b'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();

  const latestPoint = chartPoints.at(-1);
  ctx.beginPath(); ctx.arc(latestPoint.x, latestPoint.y, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#1f7d5b'; ctx.lineWidth = 2.5; ctx.stroke();

  const first = records[0];
  const last = records.at(-1);
  ui.periodValue.textContent = brl.format(last.cotacaoVenda);
  ui.start.textContent = formatDate(first.dataHoraCotacao);
  ui.end.textContent = formatDate(last.dataHoraCotacao);
  ui.periodChange.textContent = formatSignedPercentage(first.cotacaoVenda, last.cotacaoVenda);
  ui.periodChange.classList.toggle('negative', Number(last.cotacaoVenda) < Number(first.cotacaoVenda));
}

function renderConversion() {
  const latest = uniqueLatestRecord();
  const amount = Number(ui.amount.value);
  ui.result.textContent = latest && amount >= 0
    ? usd.format(amount / Number(latest.cotacaoVenda))
    : 'US$ —';
}

async function refresh({ manual = false } = {}) {
  const days = Number(ui.period.value) || 30;
  if (manual) ui.refresh.classList.add('loading');
  ui.status.textContent = 'Sincronizando com o PTAX…';

  try {
    records = await loadRecords(Math.max(days, 10));
    ui.error.hidden = true;
    renderSummary();
    renderTable();
    requestAnimationFrame(drawChart);
  } catch (error) {
    ui.error.hidden = false;
    ui.error.textContent = `Não foi possível concluir a consulta. ${error instanceof Error ? error.message : 'Tente novamente.'}`;
    ui.status.textContent = 'Falha na sincronização';
  } finally {
    ui.refresh.classList.remove('loading');
  }
}

function initialize() {
  ui.period.addEventListener('change', () => refresh());
  ui.refresh.addEventListener('click', () => refresh({ manual: true }));
  ui.amount.addEventListener('input', renderConversion);
  window.addEventListener('resize', drawChart);

  ui.canvas.addEventListener('mousemove', (event) => {
    if (!chartPoints.length) return;
    const bounds = ui.canvas.getBoundingClientRect();
    const mouseX = event.clientX - bounds.left;
    const nearest = chartPoints.reduce((selected, point) =>
      Math.abs(point.x - mouseX) < Math.abs(selected.x - mouseX) ? point : selected
    );
    ui.tooltip.innerHTML = `<strong>${formatDate(nearest.record.dataHoraCotacao)}</strong><br>${brl.format(nearest.record.cotacaoVenda)}`;
    ui.tooltip.hidden = false;
    ui.tooltip.style.left = `${Math.min(Math.max(nearest.x, 58), bounds.width - 58)}px`;
    ui.tooltip.style.top = `${Math.max(nearest.y - 64, 4)}px`;
  });
  ui.canvas.addEventListener('mouseleave', () => { ui.tooltip.hidden = true; });

  refresh();
  window.setInterval(() => refresh(), 5 * 60 * 1000);
}

document.addEventListener('DOMContentLoaded', initialize);
