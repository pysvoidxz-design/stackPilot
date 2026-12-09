const API_BASE = 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata';
const elements = {
  buy: document.querySelector('#buy-value'), sell: document.querySelector('#sell-value'),
  buyDate: document.querySelector('#buy-date'), sellDate: document.querySelector('#sell-date'),
  today: document.querySelector('#today-label'), status: document.querySelector('#status-label'),
  error: document.querySelector('#error-banner'), period: document.querySelector('#period-select'),
  rows: document.querySelector('#quotes-body'), count: document.querySelector('#results-count'),
  periodValue: document.querySelector('#period-value'), change: document.querySelector('#period-change'),
  start: document.querySelector('#range-start'), end: document.querySelector('#range-end'),
  amount: document.querySelector('#brl-input'), result: document.querySelector('#usd-result'),
  canvas: document.querySelector('#history-chart'), tooltip: document.querySelector('#chart-tooltip')
};
let quotes = [];
let chartPoints = [];
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const datePt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });

function apiDate(date) {
  return `${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}-${date.getUTCFullYear()}`;
}
function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : datePt.format(date);
}
function requestUrl(days) {
  const end = new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - days);
  const params = new URLSearchParams({ '@dataInicial': `'${apiDate(start)}'`, '@dataFinalCotacao': `'${apiDate(end)}'`, '$format': 'json' });
  return `${API_BASE}/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)?${params}`;
}
async function fetchQuotes(days) {
  const response = await fetch(requestUrl(days), { headers: { Accept: 'application/json' }, cache: 'no-store' });
  if (!response.ok) throw new Error(`O serviço do Banco Central respondeu com o código ${response.status}.`);
  const payload = await response.json();
  if (!Array.isArray(payload.value)) throw new Error('A resposta do Banco Central veio em um formato inesperado.');
  return payload.value.sort((a, b) => new Date(a.dataHoraCotacao) - new Date(b.dataHoraCotacao));
}
function showError(message) {
  elements.error.textContent = `${message} Confira sua conexão e tente atualizar novamente.`;
  elements.error.hidden = false;
  elements.status.textContent = 'Não foi possível atualizar';
}
function hideError() { elements.error.hidden = true; }
function renderLatest() {
  if (!quotes.length) {
    elements.buy.textContent = elements.sell.textContent = 'Indisponível';
    elements.status.textContent = 'Nenhuma cotação encontrada neste período';
    return;
  }
  const latestDate = quotes[quotes.length - 1].dataHoraCotacao;
  const latest = quotes.filter(item => item.dataHoraCotacao === latestDate).at(-1);
  const formattedDate = formatDate(latest.dataHoraCotacao);
  elements.buy.textContent = brl.format(latest.cotacaoCompra);
  elements.sell.textContent = brl.format(latest.cotacaoVenda);
  elements.buyDate.textContent = formattedDate;
  elements.sellDate.textContent = formattedDate;
  elements.status.textContent = `Último boletim disponível · ${formattedDate}`;
  updateConverter();
}
function renderTable() {
  elements.count.textContent = `${quotes.length} ${quotes.length === 1 ? 'registro' : 'registros'}`;
  if (!quotes.length) {
    elements.rows.innerHTML = '<tr><td colspan="4" class="empty-state">Nenhuma cotação publicada para este período.</td></tr>';
    return;
  }
  const recent = [...quotes].reverse().slice(0, 100);
  elements.rows.innerHTML = recent.map(item => `<tr><td>${formatDate(item.dataHoraCotacao)}</td><td><span class="type-badge">${escapeHtml(item.tipoBoletim || 'Fechamento')}</span></td><td class="numeric">${brl.format(item.cotacaoCompra)}</td><td class="numeric strong-cell">${brl.format(item.cotacaoVenda)}</td></tr>`).join('');
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function renderChart() {
  const canvas = elements.canvas;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 1 || !quotes.length) return;
  const ratio = window.devicePixelRatio || 1;
  const height = 220;
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = height * ratio;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  const width = rect.width;
  const pad = { top: 16, right: 12, bottom: 20, left: 12 };
  const values = quotes.map(item => Number(item.cotacaoVenda)).filter(Number.isFinite);
  if (!values.length) return;
  const low = Math.min(...values), high = Math.max(...values);
  const span = high - low || 0.01;
  const min = low - span * 0.18, max = high + span * 0.18;
  chartPoints = quotes.map((item, index) => ({
    x: pad.left + (quotes.length === 1 ? (width - pad.left - pad.right) / 2 : index * (width - pad.left - pad.right) / (quotes.length - 1)),
    y: pad.top + (1 - (Number(item.cotacaoVenda) - min) / (max - min)) * (height - pad.top - pad.bottom), item
  }));
  ctx.strokeStyle = '#edf1ee'; ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) { const y = pad.top + i * (height - pad.top - pad.bottom) / 3; ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(width - pad.right, y); ctx.stroke(); }
  const gradient = ctx.createLinearGradient(0, pad.top, 0, height);
  gradient.addColorStop(0, 'rgba(20, 131, 98, .20)'); gradient.addColorStop(1, 'rgba(20, 131, 98, 0)');
  ctx.beginPath(); chartPoints.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
  ctx.lineTo(chartPoints.at(-1).x, height - pad.bottom); ctx.lineTo(chartPoints[0].x, height - pad.bottom); ctx.closePath(); ctx.fillStyle = gradient; ctx.fill();
  ctx.beginPath(); chartPoints.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
  ctx.strokeStyle = '#148362'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
  const last = chartPoints.at(-1); ctx.beginPath(); ctx.arc(last.x, last.y, 4, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#148362'; ctx.lineWidth = 2.5; ctx.stroke();
  const first = quotes[0], final = quotes.at(-1);
  elements.periodValue.textContent = brl.format(final.cotacaoVenda);
  elements.start.textContent = formatDate(first.dataHoraCotacao);
  elements.end.textContent = formatDate(final.dataHoraCotacao);
  if (quotes.length > 1) {
    const difference = Number(final.cotacaoVenda) - Number(first.cotacaoVenda);
    const percentage = Number(first.cotacaoVenda) ? (difference / Number(first.cotacaoVenda)) * 100 : 0;
    elements.change.textContent = `${difference >= 0 ? '▲' : '▼'} ${Math.abs(percentage).toFixed(2).replace('.', ',')}% no período`;
    elements.change.classList.toggle('negative', difference < 0);
  } else elements.change.textContent = '1 cotação no período';
}
function updateConverter() {
  const latest = quotes.at(-1);
  const amount = Number(elements.amount.value);
  elements.result.textContent = latest && amount >= 0 ? usd.format(amount / Number(latest.cotacaoVenda)) : 'US$ —';
}
async function loadData({ refresh = false } = {}) {
  const days = Number(elements.period.value) || 30;
  if (refresh) document.querySelector('#refresh-button').classList.add('spinning');
  elements.status.textContent = 'Buscando dados atualizados…';
  try {
    quotes = await fetchQuotes(Math.max(days, 10));
    hideError();
    renderLatest(); renderTable(); renderChart();
    if (!quotes.length) showError('Não há cotações disponíveis na janela consultada.');
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Não foi possível consultar a API.');
    if (!quotes.length) elements.rows.innerHTML = '<tr><td colspan="4" class="empty-state">Não foi possível carregar os dados. Tente novamente.</td></tr>';
  } finally {
    document.querySelector('#refresh-button').classList.remove('spinning');
  }
}
function init() {
  elements.today.textContent = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full' }).format(new Date());
  elements.period.addEventListener('change', () => loadData());
  document.querySelector('#refresh-button').addEventListener('click', () => loadData({ refresh: true }));
  elements.amount.addEventListener('input', updateConverter);
  window.addEventListener('resize', renderChart);
  elements.canvas.addEventListener('mousemove', event => {
    if (!chartPoints.length) return;
    const rect = elements.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const point = chartPoints.reduce((closest, current) => Math.abs(current.x - x) < Math.abs(closest.x - x) ? current : closest);
    elements.tooltip.innerHTML = `<strong>${formatDate(point.item.dataHoraCotacao)}</strong><br>${brl.format(point.item.cotacaoVenda)}`;
    elements.tooltip.hidden = false;
    elements.tooltip.style.left = `${Math.min(Math.max(point.x, 48), rect.width - 48)}px`;
    elements.tooltip.style.top = `${Math.max(point.y - 56, 0)}px`;
  });
  elements.canvas.addEventListener('mouseleave', () => { elements.tooltip.hidden = true; });
  loadData();
  // Atualiza periodicamente para manter a cotação sincronizada sem recarregar a página.
  window.setInterval(() => loadData(), 5 * 60 * 1000);
}
document.addEventListener('DOMContentLoaded', init);
