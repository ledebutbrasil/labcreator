const storageKeys = {
  materials: 'labcreator_materials',
  formulas: 'labcreator_formulas',
};

const statusLabels = {
  development: 'Development',
  pending_sample: 'Pending Sample',
  approved_sample: 'Approved Sample',
  rejected_discarded: 'Rejected/Discarded',
};

function createId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

const sampleMaterials = [
  { id: createId(), name: 'Água deionizada', cost_per_kg: 3.5, supplier: 'AquaChem', category: 'Veículo', created_at: new Date().toISOString() },
  { id: createId(), name: 'Glicerina', cost_per_kg: 18, supplier: 'BioAtivos', category: 'Umectante', created_at: new Date().toISOString() },
  { id: createId(), name: 'Conservante', cost_per_kg: 48, supplier: 'SafeCos', category: 'Conservação', created_at: new Date().toISOString() },
];

function loadOrSeed(key, fallback) {
  const existing = JSON.parse(localStorage.getItem(key) || '[]');
  if (existing.length) return existing;
  localStorage.setItem(key, JSON.stringify(fallback));
  return fallback;
}

let state = {
  materials: loadOrSeed(storageKeys.materials, sampleMaterials),
  formulas: JSON.parse(localStorage.getItem(storageKeys.formulas) || '[]'),
  generated: null,
};

const navBtns = document.querySelectorAll('.nav-btn');
const pages = document.querySelectorAll('.page');

navBtns.forEach((btn) => btn.addEventListener('click', () => {
  navBtns.forEach((b) => b.classList.remove('active'));
  pages.forEach((p) => p.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById(`page-${btn.dataset.page}`).classList.add('active');
  if (btn.dataset.page === 'kanban') renderKanban();
}));

function persist() {
  localStorage.setItem(storageKeys.materials, JSON.stringify(state.materials));
  localStorage.setItem(storageKeys.formulas, JSON.stringify(state.formulas));
}

function money(v) { return `R$ ${Number(v).toFixed(2)}`; }

function toast(message) {
  const t = document.getElementById('toast');
  t.textContent = message;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2200);
}

function mockAIGenerate(prompt, weight, limit) {
  const defaults = [
    { name: 'Água deionizada', percentage: 60, cost_per_kg: 3.5, is_external: false },
    { name: 'Glicerina', percentage: 5, cost_per_kg: 18, is_external: false },
    { name: 'Emulsionante não iônico', percentage: 6, cost_per_kg: 35, is_external: true },
    { name: 'Óleo vegetal leve', percentage: 12, cost_per_kg: 28, is_external: true },
    { name: 'Conservante', percentage: 1, cost_per_kg: 48, is_external: false },
    { name: 'Ativo principal', percentage: 4, cost_per_kg: 120, is_external: true },
    { name: 'Espessante', percentage: 1, cost_per_kg: 55, is_external: false },
    { name: 'Fragrância', percentage: 0.4, cost_per_kg: 80, is_external: true },
    { name: 'Ajuste pH', percentage: 0.6, cost_per_kg: 12, is_external: false },
    { name: 'Fase complementar', percentage: 10, cost_per_kg: 20, is_external: true },
  ];

  const base = defaults.map((item) => {
    const found = state.materials.find((m) => m.name.toLowerCase() === item.name.toLowerCase());
    return found ? { ...item, cost_per_kg: Number(found.cost_per_kg), is_external: false } : item;
  });

  const total = base.reduce((acc, i) => acc + i.percentage, 0);
  if (Math.abs(total - 100) > 0.001) base[0].percentage += 100 - total;

  const ingredients = base.map((i) => ({
    ...i,
    costForBatch: (i.percentage / 100) * weight * (i.cost_per_kg / 1000),
  }));

  const totalCost = ingredients.reduce((acc, i) => acc + i.costForBatch, 0);
  return {
    name: prompt || 'Nova fórmula cosmética',
    description: prompt || 'Fórmula gerada pela IA',
    ingredients,
    totalCost,
    overBudget: limit ? totalCost > limit : false,
  };
}

document.getElementById('generateBtn').addEventListener('click', () => {
  const prompt = document.getElementById('prompt').value.trim();
  const weight = Number(document.getElementById('weight').value || 100);
  const costLimit = Number(document.getElementById('costLimit').value || 0);
  state.generated = mockAIGenerate(prompt, weight, costLimit);

  const tbody = document.getElementById('formulaTable');
  tbody.innerHTML = '';
  state.generated.ingredients.forEach((ing) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${ing.name}</td>
      <td>${ing.percentage.toFixed(2)}%</td>
      <td>${money(ing.cost_per_kg)}</td>
      <td>${money(ing.costForBatch)}</td>
      <td>${ing.is_external ? 'Externo' : 'Base interna'}</td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById('formulaResult').classList.remove('hidden');
  document.getElementById('totalCost').textContent = `Custo total: ${money(state.generated.totalCost)}${state.generated.overBudget ? ' (acima do limite)' : ''}`;
});

document.getElementById('saveFormulaBtn').addEventListener('click', () => {
  if (!state.generated) return;
  const formula = {
    id: createId(),
    code: `LOT-${Date.now().toString().slice(-8)}`,
    name: state.generated.name,
    description: state.generated.description,
    prompt: state.generated.description,
    total_weight_g: Number(document.getElementById('weight').value || 100),
    cost_limit: Number(document.getElementById('costLimit').value || 0),
    total_cost: state.generated.totalCost,
    status: 'development',
    created_at: new Date().toISOString(),
    ingredients: state.generated.ingredients.map((i) => ({
      ingredient_name: i.name,
      percentage: i.percentage,
      cost_per_kg: i.cost_per_kg,
      is_external: i.is_external,
    })),
  };
  state.formulas.unshift(formula);
  persist();
  renderArchive();
  renderKanban();
  toast('Fórmula salva no arquivo.');
});

const materialForm = document.getElementById('materialForm');
materialForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const id = document.getElementById('materialId').value;
  const payload = {
    id: id || createId(),
    name: document.getElementById('materialName').value.trim(),
    cost_per_kg: Number(document.getElementById('materialCost').value),
    supplier: document.getElementById('materialSupplier').value.trim(),
    category: document.getElementById('materialCategory').value.trim(),
    created_at: new Date().toISOString(),
  };

  if (id) {
    const idx = state.materials.findIndex((m) => m.id === id);
    state.materials[idx] = payload;
    toast('Matéria-prima atualizada.');
  } else {
    state.materials.unshift(payload);
    toast('Matéria-prima cadastrada.');
  }

  materialForm.reset();
  document.getElementById('materialId').value = '';
  persist();
  renderMaterials();
});

function renderMaterials() {
  const q = document.getElementById('materialSearch').value.toLowerCase().trim();
  const tbody = document.getElementById('materialsTable');
  tbody.innerHTML = '';

  const filtered = state.materials.filter((m) => `${m.name} ${m.supplier} ${m.category}`.toLowerCase().includes(q));
  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="5">Nenhuma matéria-prima encontrada.</td></tr>';
    return;
  }

  filtered.forEach((m) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${m.name}</td>
      <td>${money(m.cost_per_kg)}</td>
      <td>${m.supplier || '-'}</td>
      <td>${m.category || '-'}</td>
      <td>
        <button class="action-btn" data-edit="${m.id}">Editar</button>
        <button class="action-btn" data-del="${m.id}">Excluir</button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => editMaterial(b.dataset.edit); });
  tbody.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => deleteMaterial(b.dataset.del); });
}

function editMaterial(id) {
  const m = state.materials.find((x) => x.id === id);
  if (!m) return;
  document.getElementById('materialId').value = m.id;
  document.getElementById('materialName').value = m.name;
  document.getElementById('materialCost').value = m.cost_per_kg;
  document.getElementById('materialSupplier').value = m.supplier;
  document.getElementById('materialCategory').value = m.category;
}

function deleteMaterial(id) {
  state.materials = state.materials.filter((m) => m.id !== id);
  persist();
  renderMaterials();
  toast('Matéria-prima removida.');
}

function renderArchive() {
  const q = document.getElementById('formulaSearch').value.toLowerCase().trim();
  const tbody = document.getElementById('archiveTable');
  tbody.innerHTML = '';

  const filtered = state.formulas.filter((f) => `${f.code} ${f.name} ${f.status}`.toLowerCase().includes(q));
  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="5">Nenhuma fórmula salva até o momento.</td></tr>';
    return;
  }

  filtered.forEach((f) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${f.code}</td>
      <td>${new Date(f.created_at).toLocaleDateString('pt-BR')}</td>
      <td>${f.name}</td>
      <td><span class="badge ${f.status}">${statusLabels[f.status]}</span></td>
      <td>${money(f.total_cost)}</td>
    `;
    tbody.appendChild(tr);
  });
}

function renderKanban() {
  const board = document.getElementById('kanbanBoard');
  const statuses = Object.keys(statusLabels);
  board.innerHTML = statuses.map((status) => `
    <div class="kanban-col" data-status="${status}">
      <h4>${statusLabels[status]}</h4>
      <div class="kanban-drop" data-status="${status}"></div>
    </div>
  `).join('');

  statuses.forEach((status) => {
    const drop = board.querySelector(`.kanban-drop[data-status="${status}"]`);
    const cards = state.formulas.filter((f) => f.status === status);
    if (!cards.length) {
      drop.innerHTML = '<p class="empty">Sem fórmulas neste status.</p>';
    }

    cards.forEach((f) => {
      const el = document.createElement('article');
      el.className = 'card-item';
      el.draggable = true;
      el.dataset.id = f.id;
      el.innerHTML = `
        <strong>${f.code}</strong>
        <p>${f.name}</p>
        <small>${new Date(f.created_at).toLocaleDateString('pt-BR')} - ${money(f.total_cost)}</small>
      `;
      el.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', f.id));
      drop.appendChild(el);
    });

    drop.addEventListener('dragover', (e) => e.preventDefault());
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain');
      const formula = state.formulas.find((x) => x.id === id);
      if (!formula) return;
      formula.status = status;
      persist();
      renderArchive();
      renderKanban();
      toast(`Status atualizado para ${statusLabels[status]}.`);
    });
  });
}

document.getElementById('materialSearch').addEventListener('input', renderMaterials);
document.getElementById('formulaSearch').addEventListener('input', renderArchive);

renderMaterials();
renderArchive();
renderKanban();
