import React, { useRef, useState } from 'react';
import {
  Camera,
  Copy,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { ImagePickerField } from '../../components/ImagePickerField';
import { COMMERCIAL_SEGMENTS, GENERATED_ASSETS, PRODUCT_IMAGE_PRESETS } from '../../constants/commerce';
import { useApp } from '../../context/AppContext';
import {
  deleteCategory,
  recordInventoryMovement,
  saveCategory,
  saveProduct,
  softDeleteProduct,
} from '../../services/firestoreService';
import { Branch, Category, InventoryMovement, Product, Store, Supplier } from '../../types';
import { exportToCSV, formatBRL, formatDateTimeBR } from '../../utils/format';

export const ProductsTab: React.FC<{
  storeId: string;
  segment: string;
  products: Product[];
  categories: Category[];
  suppliers: Supplier[];
  onReload: () => Promise<void>;
}> = ({ storeId, segment, products, categories, suppliers, onReload }) => {
  const { notify } = useApp();
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Todas');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const segDef = COMMERCIAL_SEGMENTS.find((s) => s.name === segment) || COMMERCIAL_SEGMENTS[0];

  const [form, setForm] = useState({
    name: '',
    description: '',
    categoryName: categories[0]?.name || segDef.defaultCategories[0] || 'Geral',
    imageUrl: segDef.sampleImage || GENERATED_ASSETS.heroCommerce,
    sku: '',
    barcode: '',
    costPrice: 0,
    salePrice: 0,
    promoPrice: 0,
    stock: 0,
    minStock: 5,
    supplierId: '',
    brand: '',
    unit: 'un',
    isCombo: false,
    variantsText: '',
    expiryDate: '',
    batchCode: '',
    active: true,
  });

  const openNew = () => {
    setEditing(null);
    setForm({
      name: '',
      description: '',
      categoryName: categories[0]?.name || segDef.defaultCategories[0] || 'Geral',
      imageUrl: segDef.sampleImage || GENERATED_ASSETS.heroCommerce,
      sku: '',
      barcode: '',
      costPrice: 0,
      salePrice: 0,
      promoPrice: 0,
      stock: 0,
      minStock: 5,
      supplierId: '',
      brand: '',
      unit: 'un',
      isCombo: false,
      variantsText: '',
      expiryDate: '',
      batchCode: '',
      active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name,
      description: p.description || '',
      categoryName: p.categoryName || 'Geral',
      imageUrl: p.imageUrl || segDef.sampleImage,
      sku: p.sku || '',
      barcode: p.barcode || '',
      costPrice: p.costPrice,
      salePrice: p.salePrice,
      promoPrice: p.promoPrice || 0,
      stock: p.stock,
      minStock: p.minStock,
      supplierId: p.supplierId || '',
      brand: p.brand || '',
      unit: p.unit || 'un',
      isCombo: Boolean(p.isCombo),
      variantsText: (p.variants || []).map((v) => v.label).join(', '),
      expiryDate: p.expiryDate || '',
      batchCode: p.batchCode || '',
      active: p.active,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const variants = form.variantsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 30)
      .map((label) => ({ label, attributes: {} }));

    await saveProduct(storeId, {
      id: editing?.id,
      createdAt: editing?.createdAt,
      name: form.name.trim(),
      description: form.description,
      categoryName: form.categoryName,
      imageUrl: form.imageUrl,
      sku: form.sku,
      barcode: form.barcode,
      costPrice: Number(form.costPrice),
      salePrice: Number(form.salePrice),
      promoPrice: form.promoPrice > 0 ? Number(form.promoPrice) : undefined,
      stock: Number(form.stock),
      minStock: Number(form.minStock),
      supplierId: form.supplierId || undefined,
      brand: form.brand || undefined,
      unit: form.unit || 'un',
      isCombo: form.isCombo,
      variants: variants.length > 0 ? variants : undefined,
      expiryDate: form.expiryDate || undefined,
      batchCode: form.batchCode || undefined,
      active: form.active,
    });
    setModalOpen(false);
    await onReload();
    notify('success', editing ? 'Produto atualizado!' : 'Produto cadastrado!');
  };

  const handleDuplicate = async (p: Product) => {
    await saveProduct(storeId, {
      ...p,
      id: undefined,
      createdAt: undefined,
      name: `${p.name} (Cópia)`,
      sku: p.sku ? `${p.sku}-2` : undefined,
    });
    await onReload();
    notify('success', 'Produto duplicado.');
  };

  const handleStartBarcodeCamera = async () => {
    try {
      setScanning(true);
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const Detector = (window as unknown as { BarcodeDetector?: new () => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
      if (!Detector) {
        notify('info', 'Câmera aberta; digite o código se seu navegador não suportar leitura automática.');
        return;
      }
      const detector = new Detector();
      const timer = window.setInterval(async () => {
        if (!videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length > 0) {
            setForm((f) => ({ ...f, barcode: codes[0].rawValue }));
            window.clearInterval(timer);
            stream.getTracks().forEach((t) => t.stop());
            setScanning(false);
            notify('success', `Código lido: ${codes[0].rawValue}`);
          }
        } catch {
          // aguarda próximo quadro
        }
      }, 450);
    } catch {
      setScanning(false);
      notify('error', 'Não foi possível acessar a câmera.');
    }
  };

  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const text = String(reader.result || '');
      const lines = text.split(/\r?\n/).slice(1).filter((l) => l.trim());
      let imported = 0;
      for (const line of lines.slice(0, 50)) {
        const cols = line.split(/[;,]/).map((c) => c.replace(/^"|"$/g, '').trim());
        if (cols[0]) {
          await saveProduct(storeId, {
            name: cols[0],
            categoryName: cols[1] || 'Geral',
            costPrice: Number(cols[2]) || 0,
            salePrice: Number(cols[3]) || 0,
            stock: Number(cols[4]) || 0,
            minStock: Number(cols[5]) || 5,
            barcode: cols[6] || '',
            active: true,
          });
          imported++;
        }
      }
      await onReload();
      notify('success', `${imported} produto(s) importado(s) com sucesso!`);
    };
    reader.readAsText(file);
  };

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase();
    const mSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.sku || '').toLowerCase().includes(q) ||
      (p.barcode || '').toLowerCase().includes(q);
    const mCat = catFilter === 'Todas' || p.categoryName === catFilter;
    return mSearch && mCat;
  });

  const profitMargin =
    form.salePrice > 0 ? (((form.salePrice - form.costPrice) / form.salePrice) * 100).toFixed(1) : '0.0';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nome, SKU ou código de barras..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
          >
            <option value="Todas">Todas categorias</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" /> Importar CSV
            <input type="file" accept=".csv,.txt" onChange={handleImportCSV} className="hidden" />
          </label>
          <button
            onClick={() =>
              exportToCSV(
                'produtos-lojix.csv',
                ['Nome', 'Categoria', 'Custo', 'Venda', 'Estoque', 'Minimo', 'CodigoBarras'],
                products.map((p) => [p.name, p.categoryName || '', p.costPrice, p.salePrice, p.stock, p.minStock, p.barcode || ''])
              )
            }
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Exportar
          </button>
          <button
            onClick={openNew}
            className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Novo Produto
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
            <tr>
              <th className="py-3 px-4">Produto</th>
              <th className="py-3 px-4">Categoria</th>
              <th className="py-3 px-4 text-right">Custo</th>
              <th className="py-3 px-4 text-right">Venda</th>
              <th className="py-3 px-4 text-right">Margem</th>
              <th className="py-3 px-4 text-right">Estoque</th>
              <th className="py-3 px-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500">
                  Nenhum produto cadastrado. Clique em "Novo Produto" para começar.
                </td>
              </tr>
            ) : (
              filtered.map((p) => {
                const margin = p.salePrice > 0 ? (((p.salePrice - p.costPrice) / p.salePrice) * 100).toFixed(0) : '0';
                return (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={p.imageUrl || segDef.sampleImage || GENERATED_ASSETS.heroCommerce}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                        <div>
                          <p className="font-bold">{p.name}</p>
                          <p className="text-[11px] text-slate-400">
                            {p.sku || 'Sem SKU'} {p.barcode ? `· ${p.barcode}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">{p.categoryName || '—'}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{formatBRL(p.costPrice)}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-bold">{formatBRL(p.salePrice)}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-emerald-600 font-semibold">{margin}%</td>
                    <td
                      className={`py-3 px-4 text-right tabular-nums font-bold ${
                        p.stock <= p.minStock ? 'text-amber-600' : ''
                      }`}
                    >
                      {p.stock} {p.unit || 'un'}
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button onClick={() => openEdit(p)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700" title="Editar">
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDuplicate(p)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700" title="Duplicar">
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={async () => {
                          await softDeleteProduct(storeId, p);
                          await onReload();
                          notify('info', 'Produto inativado.');
                        }}
                        className="p-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600"
                        title="Excluir"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="max-w-2xl w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 max-h-[90vh] overflow-y-auto space-y-4"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold">{editing ? 'Editar Produto' : 'Novo Produto'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-xs underline">
                Fechar
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <ImagePickerField
                  label="Foto do Produto (1 foto na vitrine do App)"
                  folder="products"
                  aspect="landscape"
                  value={form.imageUrl}
                  onChange={(url) => setForm({ ...form, imageUrl: url })}
                  presets={PRODUCT_IMAGE_PRESETS}
                  helperText="Adicione uma foto atraente para o cliente visualizar na loja virtual."
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Nome do produto *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Descrição (aparece abaixo da foto no App)</label>
                <input
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Ex: Pão brioche, 2 blends 160g, cheddar e bacon crocante..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Categoria</label>
                <select
                  value={form.categoryName}
                  onChange={(e) => setForm({ ...form, categoryName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                  <option value="Geral">Geral</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Fornecedor</label>
                <select
                  value={form.supplierId}
                  onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                >
                  <option value="">Sem fornecedor</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Preço de Compra (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={form.costPrice}
                  onChange={(e) => setForm({ ...form, costPrice: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Preço de Venda (R$) · Margem: {profitMargin}%
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={form.salePrice}
                  onChange={(e) => setForm({ ...form, salePrice: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Estoque Atual</label>
                <input
                  type="number"
                  required
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Estoque Mínimo</label>
                <input
                  type="number"
                  required
                  value={form.minStock}
                  onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Código Interno (SKU)</label>
                <input
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Código de Barras</label>
                <div className="flex gap-2">
                  <input
                    value={form.barcode}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleStartBarcodeCamera}
                    className="px-3 rounded-lg border border-slate-200 dark:border-slate-800"
                    title="Ler código pela câmera"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">
                  Variações ({segDef.variantLabels.join(' / ')}) — separe por vírgula
                </label>
                <input
                  value={form.variantsText}
                  onChange={(e) => setForm({ ...form, variantsText: e.target.value })}
                  placeholder={
                    segDef.group === 'fashion'
                      ? 'Ex: P Preto, M Preto, G Branco, 39, 40, 41'
                      : segDef.group === 'food'
                        ? 'Ex: Tradicional, Com Bacon Extra, Sem Cebola'
                        : 'Ex: 100ml Lavanda, 200ml Baunilha'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Marca</label>
                <input
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Validade / Lote</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={form.expiryDate}
                    onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                    className="px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                  />
                  <input
                    value={form.batchCode}
                    onChange={(e) => setForm({ ...form, batchCode: e.target.value })}
                    placeholder="Lote"
                    className="px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                  />
                </div>
              </div>
            </div>

            {scanning && (
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
                <video ref={videoRef} className="w-full h-40 object-cover" />
              </div>
            )}

            <div className="flex items-center gap-4 text-xs">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.isCombo}
                  onChange={(e) => setForm({ ...form, isCombo: e.target.checked })}
                />
                É um Kit / Combo
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                />
                Produto Ativo na Vitrine
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
            >
              Salvar Produto
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export const CategoriesTab: React.FC<{
  storeId: string;
  categories: Category[];
  onReload: () => Promise<void>;
}> = ({ storeId, categories, onReload }) => {
  const { notify } = useApp();
  const [name, setName] = useState('');

  return (
    <div className="max-w-2xl space-y-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          await saveCategory(storeId, { name, sortOrder: categories.length + 1 });
          setName('');
          await onReload();
          notify('success', 'Categoria salva.');
        }}
        className="flex gap-2"
      >
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome da nova categoria..."
          className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
        />
        <button type="submit" className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
          Adicionar
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
        {categories.map((c) => (
          <div key={c.id} className="p-4 flex items-center justify-between text-sm">
            <span className="font-semibold">{c.name}</span>
            <button
              onClick={async () => {
                await deleteCategory(storeId, c.id);
                await onReload();
              }}
              className="text-xs text-red-600 hover:underline"
            >
              Remover
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export const InventoryTab: React.FC<{
  store: Store;
  products: Product[];
  movements: InventoryMovement[];
  branches: Branch[];
  onReload: () => Promise<void>;
}> = ({ store, products, movements, branches, onReload }) => {
  const { user, notify } = useApp();
  const [productId, setProductId] = useState(products[0]?.id || '');
  const [type, setType] = useState<InventoryMovement['type']>('entry');
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [targetBranchId, setTargetBranchId] = useState('');

  const handleMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId || !user) return;
    try {
      await recordInventoryMovement({
        store,
        productId,
        type,
        quantity: Number(quantity),
        reason: reason || `Movimentação (${type})`,
        batchCode: batchCode || undefined,
        expiryDate: expiryDate || undefined,
        targetBranchId: type === 'transfer' ? targetBranchId : undefined,
        userId: user.uid,
        userName: user.displayName || user.email || 'Operador',
      });
      setReason('');
      await onReload();
      notify('success', 'Estoque atualizado de forma transacional!');
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Erro ao movimentar estoque.');
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleMove}
        className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit"
      >
        <h2 className="text-base font-bold">Movimentação Transacional de Estoque</h2>
        <select
          required
          value={productId}
          onChange={(e) => setProductId(e.target.value)}
          className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
        >
          <option value="">Selecione o produto...</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} (Atual: {p.stock})
            </option>
          ))}
        </select>

        <div className="grid grid-cols-2 gap-3">
          <select
            value={type}
            onChange={(e) => setType(e.target.value as InventoryMovement['type'])}
            className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
          >
            <option value="entry">Entrada</option>
            <option value="exit">Saída</option>
            <option value="return">Devolução</option>
            <option value="adjustment">Ajuste (+/-)</option>
            <option value="transfer">Transferência filial</option>
          </select>
          <input
            type="number"
            required
            value={quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
            placeholder="Qtd"
            className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
          />
        </div>

        {type === 'transfer' && (
          <select
            value={targetBranchId}
            onChange={(e) => setTargetBranchId(e.target.value)}
            className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
          >
            <option value="">Filial de destino...</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.city})
              </option>
            ))}
          </select>
        )}

        <div className="grid grid-cols-2 gap-3">
          <input
            value={batchCode}
            onChange={(e) => setBatchCode(e.target.value)}
            placeholder="Lote (opcional)"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
          />
          <input
            type="date"
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
          />
        </div>

        <input
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Motivo / Nota Fiscal / Inventário *"
          className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
        />

        <button type="submit" className="w-full py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold">
          Registrar Movimentação
        </button>
      </form>

      <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-sm">
          Histórico Auditável de Movimentações
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-2.5 px-3">Data</th>
                <th className="py-2.5 px-3">Produto</th>
                <th className="py-2.5 px-3">Tipo</th>
                <th className="py-2.5 px-3 text-right">Qtd</th>
                <th className="py-2.5 px-3 text-right">Saldo</th>
                <th className="py-2.5 px-3">Responsável</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {movements.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 px-3 tabular-nums">{formatDateTimeBR(m.createdAt)}</td>
                  <td className="py-2.5 px-3">
                    <p className="font-semibold">{m.productName}</p>
                    <p className="text-[11px] text-slate-400">{m.reason}</p>
                  </td>
                  <td className="py-2.5 px-3">{m.type}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-bold">{m.quantity}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{m.newStock}</td>
                  <td className="py-2.5 px-3">{m.userName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
