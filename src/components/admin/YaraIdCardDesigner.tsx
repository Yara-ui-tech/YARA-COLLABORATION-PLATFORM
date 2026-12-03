import React, { useState, useRef, useEffect } from 'react';
import {
  Undo2,
  Redo2,
  RotateCcw,
  Save,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  Plus,
  Upload,
  ZoomIn,
  ZoomOut,
  Layers,
  Palette,
  Sliders,
  Download,
  Printer,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  History,
  Image as ImageIcon,
  Type,
  Square,
  Star,
  FlipHorizontal2
} from 'lucide-react';
import {
  IdCardLayer,
  IdCardRenderData,
  IdCardRoleConfig,
  IdCardSide,
  IdCardSideConfig,
  IdCardSystemSettings,
  IdCardTemplateRecord
} from '../../types/idCardDesigner';
import {
  addMonthsToIsoDate,
  createDefaultIdCardSides,
  duplicateIdCardTemplate,
  formatIsoDate,
  saveIdCardTemplate,
  setDefaultIdCardTemplate,
  uploadIdCardAsset
} from '../../services/idCardManagementService';
import {
  YaraIdCardRenderer,
  exportIdCardDoubleSidedPdf,
  exportIdCardPng,
  printIdCardDoubleSided
} from '../membership/YaraIdCardRenderer';

interface SampleMemberOption {
  id: string;
  fullName: string;
  memberId: string;
  photoUrl?: string | null;
  roleLabel: string;
}

interface Props {
  templates: IdCardTemplateRecord[];
  roles: IdCardRoleConfig[];
  settings: IdCardSystemSettings;
  sampleMembers: SampleMemberOption[];
  admin?: { id?: string; name?: string };
  onTemplatesChanged: () => Promise<void>;
}

interface EditorSnapshot {
  front: IdCardSideConfig;
  back: IdCardSideConfig;
}

const FONT_OPTIONS = [
  { label: 'Inter / Modern Sans', value: "'Inter', Arial, sans-serif" },
  { label: 'Georgia / Executive Serif', value: "Georgia, 'Times New Roman', serif" },
  { label: 'Montserrat / Geometric', value: "'Montserrat', 'Inter', sans-serif" },
  { label: 'Consolas / Monospace ID', value: "Consolas, 'Courier New', monospace" }
];

const PLACEHOLDER_TOKENS = [
  '{{full_name}}',
  '{{member_id}}',
  '{{role}}',
  '{{issue_date}}',
  '{{expiry_date}}',
  '{{website}}',
  '{{email}}',
  '{{org_name}}'
];

export const YaraIdCardDesigner: React.FC<Props> = ({
  templates,
  roles,
  settings,
  sampleMembers,
  admin,
  onTemplatesChanged
}) => {
  const initialTemplate = templates.find(t => t.is_default) || templates[0];

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(initialTemplate?.id || '');
  const [templateName, setTemplateName] = useState<string>(initialTemplate?.template_name || 'Official YARA Corporate CR80 Card');
  const [templateRoleKey, setTemplateRoleKey] = useState<string>(initialTemplate?.role_key || '');
  const [activeSide, setActiveSide] = useState<IdCardSide>('front');
  const [previewMode, setPreviewMode] = useState<boolean>(false);
  const [showSafeGuides, setShowSafeGuides] = useState<boolean>(true);
  const [includeBleed, setIncludeBleed] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(100);
  const [leftTab, setLeftTab] = useState<'layers' | 'theme' | 'versions'>('layers');

  const [frontConfig, setFrontConfig] = useState<IdCardSideConfig>(() =>
    JSON.parse(JSON.stringify(initialTemplate?.front_design_configuration || createDefaultIdCardSides(settings).front))
  );
  const [backConfig, setBackConfig] = useState<IdCardSideConfig>(() =>
    JSON.parse(JSON.stringify(initialTemplate?.back_design_configuration || createDefaultIdCardSides(settings).back))
  );

  const [history, setHistory] = useState<EditorSnapshot[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [previewMemberId, setPreviewMemberId] = useState<string>(sampleMembers[0]?.id || '');
  const [previewRoleKey, setPreviewRoleKey] = useState<string>(roles[0]?.role_key || 'MEMBER');

  const [saving, setSaving] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const frontSvgRef = useRef<SVGSVGElement | null>(null);
  const backSvgRef = useRef<SVGSVGElement | null>(null);
  const logoUploadRef = useRef<HTMLInputElement | null>(null);
  const sigUploadRef = useRef<HTMLInputElement | null>(null);
  const bgUploadRef = useRef<HTMLInputElement | null>(null);
  const layerImgUploadRef = useRef<HTMLInputElement | null>(null);

  const activeTemplate = templates.find(t => t.id === selectedTemplateId) || initialTemplate;

  // Load selected template into editor state when switched
  const loadTemplateIntoEditor = (tpl: IdCardTemplateRecord) => {
    const f = JSON.parse(JSON.stringify(tpl.front_design_configuration));
    const b = JSON.parse(JSON.stringify(tpl.back_design_configuration));
    setSelectedTemplateId(tpl.id);
    setTemplateName(tpl.template_name);
    setTemplateRoleKey(tpl.role_key || '');
    setFrontConfig(f);
    setBackConfig(b);
    setSelectedLayerId(null);
    setHistory([{ front: f, back: b }]);
    setHistoryIdx(0);
  };

  useEffect(() => {
    if (history.length === 0 && frontConfig && backConfig) {
      setHistory([{ front: JSON.parse(JSON.stringify(frontConfig)), back: JSON.parse(JSON.stringify(backConfig)) }]);
      setHistoryIdx(0);
    }
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const pushHistory = (nextFront: IdCardSideConfig, nextBack: IdCardSideConfig) => {
    const snap: EditorSnapshot = {
      front: JSON.parse(JSON.stringify(nextFront)),
      back: JSON.parse(JSON.stringify(nextBack))
    };
    const truncated = history.slice(0, historyIdx + 1);
    const updated = [...truncated, snap].slice(-30);
    setHistory(updated);
    setHistoryIdx(updated.length - 1);
  };

  const currentConfig = activeSide === 'front' ? frontConfig : backConfig;
  const setCurrentConfig = (next: IdCardSideConfig, commit = true) => {
    if (activeSide === 'front') {
      setFrontConfig(next);
      if (commit) pushHistory(next, backConfig);
    } else {
      setBackConfig(next);
      if (commit) pushHistory(frontConfig, next);
    }
  };

  const handleUndo = () => {
    if (historyIdx <= 0) return;
    const prev = history[historyIdx - 1];
    setHistoryIdx(historyIdx - 1);
    setFrontConfig(JSON.parse(JSON.stringify(prev.front)));
    setBackConfig(JSON.parse(JSON.stringify(prev.back)));
  };

  const handleRedo = () => {
    if (historyIdx >= history.length - 1) return;
    const next = history[historyIdx + 1];
    setHistoryIdx(historyIdx + 1);
    setFrontConfig(JSON.parse(JSON.stringify(next.front)));
    setBackConfig(JSON.parse(JSON.stringify(next.back)));
  };

  const handleResetLayout = () => {
    if (!window.confirm(`Reset the ${activeSide.toUpperCase()} side back to the default YARA corporate layout?`)) return;
    const defaults = createDefaultIdCardSides(settings);
    if (activeSide === 'front') {
      setCurrentConfig(defaults.front, true);
    } else {
      setCurrentConfig(defaults.back, true);
    }
    setSelectedLayerId(null);
    showToast(`${activeSide.toUpperCase()} layout reset to official YARA corporate defaults.`);
  };

  const handleUpdateLayer = (layerId: string, patch: Partial<IdCardLayer>, commitHistory = true) => {
    const nextLayers = currentConfig.layers.map(l => (l.id === layerId ? { ...l, ...patch } : l));
    const nextCfg = { ...currentConfig, layers: nextLayers };
    setCurrentConfig(nextCfg, commitHistory);
  };

  const handleMoveLayerOrder = (layerId: string, direction: 'up' | 'down') => {
    const idx = currentConfig.layers.findIndex(l => l.id === layerId);
    if (idx === -1) return;
    const target = direction === 'up' ? idx + 1 : idx - 1;
    if (target < 0 || target >= currentConfig.layers.length) return;
    const copy = [...currentConfig.layers];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    setCurrentConfig({ ...currentConfig, layers: copy }, true);
  };

  const handleDeleteLayer = (layerId: string) => {
    const copy = currentConfig.layers.filter(l => l.id !== layerId);
    setCurrentConfig({ ...currentConfig, layers: copy }, true);
    if (selectedLayerId === layerId) setSelectedLayerId(null);
  };

  const handleAddTextLayer = () => {
    const newLayer: IdCardLayer = {
      id: `${activeSide}-text-${Date.now()}`,
      name: 'Custom Text Field',
      type: 'text',
      visible: true,
      locked: false,
      x: 340,
      y: 280,
      width: 340,
      height: 36,
      opacity: 1,
      text: 'Custom Label Text',
      fontFamily: "'Inter', Arial, sans-serif",
      fontSize: 18,
      fontWeight: 700,
      textAlign: 'left',
      color: activeSide === 'front' ? '#06143F' : '#FFFFFF'
    };
    setCurrentConfig({ ...currentConfig, layers: [...currentConfig.layers, newLayer] }, true);
    setSelectedLayerId(newLayer.id);
  };

  const handleAddShapeLayer = () => {
    const newLayer: IdCardLayer = {
      id: `${activeSide}-shape-${Date.now()}`,
      name: 'Decorative Accent Bar',
      type: 'shape',
      visible: true,
      locked: false,
      x: 320,
      y: 320,
      width: 240,
      height: 10,
      opacity: 0.9,
      shapeVariant: 'pill',
      backgroundColor: '#258BE8',
      borderRadius: 5
    };
    setCurrentConfig({ ...currentConfig, layers: [...currentConfig.layers, newLayer] }, true);
    setSelectedLayerId(newLayer.id);
  };

  const handleUploadAsset = async (
    file: File,
    purpose: 'logo' | 'signature' | 'background' | 'custom_image'
  ) => {
    setUploadingAsset(true);
    try {
      const folder =
        purpose === 'logo'
          ? 'logos'
          : purpose === 'signature'
          ? 'signatures'
          : purpose === 'background'
          ? 'backgrounds'
          : 'photos';
      const url = await uploadIdCardAsset(file, folder);

      if (purpose === 'logo') {
        const nextFront = {
          ...frontConfig,
          layers: frontConfig.layers.map(l => (l.type === 'logo' ? { ...l, imageUrl: url } : l))
        };
        const nextBack = {
          ...backConfig,
          layers: backConfig.layers.map(l => (l.type === 'logo' ? { ...l, imageUrl: url } : l))
        };
        setFrontConfig(nextFront);
        setBackConfig(nextBack);
        pushHistory(nextFront, nextBack);
        showToast('New YARA Logo uploaded and applied to Front & Back.');
      } else if (purpose === 'signature') {
        const nextBack = {
          ...backConfig,
          layers: backConfig.layers.map(l => (l.type === 'signature' ? { ...l, imageUrl: url } : l))
        };
        setBackConfig(nextBack);
        pushHistory(frontConfig, nextBack);
        setActiveSide('back');
        showToast('Executive Director signature uploaded to Back of card.');
      } else if (purpose === 'background') {
        setCurrentConfig({ ...currentConfig, backgroundImageUrl: url }, true);
        showToast(`Background image applied to ${activeSide.toUpperCase()} side.`);
      } else {
        if (selectedLayerId && currentConfig.layers.find(l => l.id === selectedLayerId)?.type === 'image') {
          handleUpdateLayer(selectedLayerId, { imageUrl: url }, true);
        } else {
          const newImgLayer: IdCardLayer = {
            id: `${activeSide}-img-${Date.now()}`,
            name: 'Uploaded Graphic',
            type: 'image',
            visible: true,
            locked: false,
            x: 420,
            y: 220,
            width: 140,
            height: 140,
            opacity: 1,
            imageUrl: url,
            borderRadius: 12
          };
          setCurrentConfig({ ...currentConfig, layers: [...currentConfig.layers, newImgLayer] }, true);
          setSelectedLayerId(newImgLayer.id);
        }
        showToast('Image added to card canvas.');
      }
    } catch (err: any) {
      alert(err?.message || 'Image upload failed.');
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleSaveTemplate = async (asNew = false) => {
    setSaving(true);
    try {
      const saved = await saveIdCardTemplate(
        {
          id: asNew ? undefined : selectedTemplateId || undefined,
          template_name: asNew ? `${templateName} (New)` : templateName,
          role_key: templateRoleKey || null,
          front_design_configuration: frontConfig,
          back_design_configuration: backConfig,
          is_default: asNew ? false : activeTemplate?.is_default ?? true
        },
        admin,
        asNew ? 'Saved as new template' : 'Saved changes from Visual Designer'
      );
      setSelectedTemplateId(saved.id);
      setTemplateName(saved.template_name);
      await onTemplatesChanged();
      showToast(asNew ? `Saved new template "${saved.template_name}".` : `Saved "${saved.template_name}" (v${saved.version}). Existing issued cards retain their original snapshot.`);
    } catch (err: any) {
      alert(err?.message || 'Failed to save template.');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!selectedTemplateId) return;
    setSaving(true);
    try {
      const copy = await duplicateIdCardTemplate(selectedTemplateId, `${templateName} (Copy)`, admin);
      await onTemplatesChanged();
      loadTemplateIntoEditor(copy);
      showToast(`Duplicated template as "${copy.template_name}".`);
    } catch (err: any) {
      alert(err?.message || 'Could not duplicate template.');
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async () => {
    if (!selectedTemplateId) return;
    await setDefaultIdCardTemplate(selectedTemplateId, admin);
    await onTemplatesChanged();
    showToast(`"${templateName}" is now the default YARA ID card template.`);
  };

  // Build live preview data using a real member from DB + chosen role
  const previewMember = sampleMembers.find(m => m.id === previewMemberId) || sampleMembers[0];
  const roleObj = roles.find(r => r.role_key === previewRoleKey) || roles[0];
  const todayIso = formatIsoDate(new Date());
  const previewExpiryIso = addMonthsToIsoDate(todayIso, settings.defaultValidityMonths || 24);

  const livePreviewData: IdCardRenderData = {
    fullName: previewMember?.fullName || 'Simbarashe Obvious Manongwa',
    memberId: previewMember?.memberId || `${roleObj?.prefix || 'YARA-M'}00001`,
    roleLabel: roleObj?.label || 'MEMBER',
    roleBadgeBg: roleObj?.badge_bg_color || '#073B91',
    roleBadgeText: roleObj?.badge_text_color || '#FFFFFF',
    photoUrl: previewMember?.photoUrl || null,
    issueDate: todayIso,
    expiryDate: previewExpiryIso,
    verificationToken: 'ymv_preview_sample_token_001',
    website: settings.website,
    email: settings.email,
    organizationName: settings.organizationName,
    signatureUrl: settings.executiveDirectorSignatureUrl,
    logoUrl: settings.logoUrl
  };

  const selectedLayer = currentConfig.layers.find(l => l.id === selectedLayerId) || null;

  return (
    <div className="space-y-4">
      {/* Hidden Asset Upload Inputs */}
      <input
        ref={logoUploadRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={e => e.target.files?.[0] && handleUploadAsset(e.target.files[0], 'logo')}
      />
      <input
        ref={sigUploadRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={e => e.target.files?.[0] && handleUploadAsset(e.target.files[0], 'signature')}
      />
      <input
        ref={bgUploadRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={e => e.target.files?.[0] && handleUploadAsset(e.target.files[0], 'background')}
      />
      <input
        ref={layerImgUploadRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={e => e.target.files?.[0] && handleUploadAsset(e.target.files[0], 'custom_image')}
      />

      {toast && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* TOP DESIGNER TOOLBAR */}
      <div className="bg-slate-900 text-white rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg">
        {/* Template Selector + Rename */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedTemplateId}
            onChange={e => {
              const found = templates.find(t => t.id === e.target.value);
              if (found) loadTemplateIntoEditor(found);
            }}
            className="bg-slate-800 border border-slate-700 text-white text-xs font-bold px-3 py-2 rounded-xl outline-none"
          >
            {templates.map(t => (
              <option key={t.id} value={t.id}>
                {t.template_name} {t.is_default ? '★ Default' : ''} (v{t.version})
              </option>
            ))}
          </select>

          <input
            type="text"
            value={templateName}
            onChange={e => setTemplateName(e.target.value)}
            placeholder="Template name"
            className="bg-slate-800 border border-slate-700 text-white text-xs font-bold px-3 py-2 rounded-xl w-52 outline-none focus:border-cyan-400"
          />

          <select
            value={templateRoleKey}
            onChange={e => setTemplateRoleKey(e.target.value)}
            className="bg-slate-800 border border-slate-700 text-cyan-200 text-xs font-bold px-2.5 py-2 rounded-xl outline-none"
            title="Optionally bind this template to a specific membership role"
          >
            <option value="">All Roles (Universal)</option>
            {roles.map(r => (
              <option key={r.role_key} value={r.role_key}>
                Role: {r.label}
              </option>
            ))}
          </select>
        </div>

        {/* History, Zoom, Preview & Save Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyIdx <= 0}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
            title="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyIdx >= history.length - 1}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
            title="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleResetLayout}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 cursor-pointer"
            title="Reset current side to default corporate layout"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <div className="flex items-center bg-slate-800 rounded-xl px-1.5 py-1 text-[11px] font-bold">
            <button type="button" onClick={() => setZoom(z => Math.max(60, z - 10))} className="p-1 hover:text-cyan-300 cursor-pointer">
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 font-mono">{zoom}%</span>
            <button type="button" onClick={() => setZoom(z => Math.min(130, z + 10))} className="p-1 hover:text-cyan-300 cursor-pointer">
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setPreviewMode(p => !p)}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              previewMode ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{previewMode ? 'Exit Preview' : 'Preview Both'}</span>
          </button>

          <button
            type="button"
            onClick={handleSetDefault}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
            title="Set as default template for new cards"
          >
            <Star className="w-3.5 h-3.5" />
            <span>Default</span>
          </button>

          <button
            type="button"
            onClick={handleDuplicate}
            disabled={saving}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Duplicate</span>
          </button>

          <button
            type="button"
            onClick={() => handleSaveTemplate(false)}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] text-[#06143F] text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-md"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Template'}</span>
          </button>
        </div>
      </div>

      {/* MAIN 3-COLUMN VISUAL DESIGNER WORKSPACE */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT PANEL: LAYERS / CARD THEME / VERSION HISTORY */}
        <div className="xl:col-span-3 bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 text-[11px] font-black">
            <button
              type="button"
              onClick={() => setLeftTab('layers')}
              className={`py-3 flex items-center justify-center gap-1 cursor-pointer ${
                leftTab === 'layers' ? 'bg-white text-indigo-700 border-b-2 border-indigo-600' : 'text-slate-500'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Layers</span>
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('theme')}
              className={`py-3 flex items-center justify-center gap-1 cursor-pointer ${
                leftTab === 'theme' ? 'bg-white text-indigo-700 border-b-2 border-indigo-600' : 'text-slate-500'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Theme</span>
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('versions')}
              className={`py-3 flex items-center justify-center gap-1 cursor-pointer ${
                leftTab === 'versions' ? 'bg-white text-indigo-700 border-b-2 border-indigo-600' : 'text-slate-500'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Versions</span>
            </button>
          </div>

          {leftTab === 'layers' && (
            <div className="p-3 space-y-3">
              {/* Quick Add Element Buttons */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={handleAddTextLayer}
                  className="py-2 px-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>+ Text</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddShapeLayer}
                  className="py-2 px-2 rounded-xl bg-cyan-50 hover:bg-cyan-100 text-cyan-800 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>+ Shape</span>
                </button>
                <button
                  type="button"
                  onClick={() => layerImgUploadRef.current?.click()}
                  disabled={uploadingAsset}
                  className="py-2 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>+ Image</span>
                </button>
              </div>

              {/* Layer List */}
              <div className="space-y-1 max-h-[430px] overflow-y-auto pr-1">
                {[...currentConfig.layers].reverse().map(layer => (
                  <div
                    key={layer.id}
                    onClick={() => setSelectedLayerId(layer.id)}
                    className={`p-2 rounded-xl border text-xs flex items-center justify-between gap-1.5 cursor-pointer transition ${
                      selectedLayerId === layer.id
                        ? 'bg-indigo-50 border-indigo-400 text-indigo-900 font-bold'
                        : 'bg-slate-50/70 border-slate-200/80 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate flex-1">{layer.name}</span>
                    <div className="flex items-center gap-0.5 shrink-0" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleMoveLayerOrder(layer.id, 'up')}
                        className="p-1 hover:bg-white rounded cursor-pointer"
                        title="Bring Forward"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveLayerOrder(layer.id, 'down')}
                        className="p-1 hover:bg-white rounded cursor-pointer"
                        title="Send Backward"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateLayer(layer.id, { visible: !layer.visible }, true)}
                        className="p-1 hover:bg-white rounded cursor-pointer"
                        title={layer.visible ? 'Hide' : 'Show'}
                      >
                        {layer.visible ? <Eye className="w-3 h-3 text-slate-600" /> : <EyeOff className="w-3 h-3 text-slate-400" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateLayer(layer.id, { locked: !layer.locked }, true)}
                        className="p-1 hover:bg-white rounded cursor-pointer"
                        title={layer.locked ? 'Unlock' : 'Lock'}
                      >
                        {layer.locked ? <Lock className="w-3 h-3 text-amber-600" /> : <Unlock className="w-3 h-3 text-slate-400" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLayer(layer.id)}
                        className="p-1 hover:bg-red-50 text-red-500 rounded cursor-pointer"
                        title="Delete Element"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {leftTab === 'theme' && (
            <div className="p-4 space-y-4 text-xs max-h-[480px] overflow-y-auto">
              <div className="space-y-2">
                <p className="font-black text-[10px] uppercase tracking-wider text-slate-500">
                  Corporate Branding Assets
                </p>
                <button
                  type="button"
                  onClick={() => logoUploadRef.current?.click()}
                  disabled={uploadingAsset}
                  className="w-full py-2 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload / Replace YARA Logo</span>
                </button>
                <button
                  type="button"
                  onClick={() => sigUploadRef.current?.click()}
                  disabled={uploadingAsset}
                  className="w-full py-2 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Executive Director Signature</span>
                </button>
                <button
                  type="button"
                  onClick={() => bgUploadRef.current?.click()}
                  disabled={uploadingAsset}
                  className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Upload Background Image ({activeSide})</span>
                </button>
                {currentConfig.backgroundImageUrl && (
                  <button
                    type="button"
                    onClick={() => setCurrentConfig({ ...currentConfig, backgroundImageUrl: '' }, true)}
                    className="w-full py-1.5 text-[11px] text-red-600 hover:underline font-bold cursor-pointer"
                  >
                    Remove Background Image
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                {[
                  { key: 'backgroundColor', label: 'Card Background' },
                  { key: 'primaryColor', label: 'Primary Navy' },
                  { key: 'secondaryColor', label: 'Royal Blue' },
                  { key: 'accentColor', label: 'Cyan Accent' },
                  { key: 'borderColor', label: 'Border Colour' },
                  { key: 'circuitColor', label: 'Circuit Pattern' }
                ].map(item => (
                  <label key={item.key} className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-600 block">{item.label}</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={(currentConfig as any)[item.key] || '#06143F'}
                        onChange={e => setCurrentConfig({ ...currentConfig, [item.key]: e.target.value }, true)}
                        className="w-7 h-7 rounded cursor-pointer border border-slate-300"
                      />
                      <span className="font-mono text-[10px] text-slate-500">{(currentConfig as any)[item.key]}</span>
                    </div>
                  </label>
                ))}
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <label className="block">
                  <span className="text-[11px] font-bold text-slate-700 flex justify-between">
                    <span>Corner Radius</span>
                    <span className="font-mono">{currentConfig.cornerRadius}px</span>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="48"
                    value={currentConfig.cornerRadius}
                    onChange={e => setCurrentConfig({ ...currentConfig, cornerRadius: Number(e.target.value) }, true)}
                    className="w-full accent-indigo-600"
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] font-bold text-slate-700 flex justify-between">
                    <span>Border Thickness</span>
                    <span className="font-mono">{currentConfig.borderWidth}px</span>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="12"
                    value={currentConfig.borderWidth}
                    onChange={e => setCurrentConfig({ ...currentConfig, borderWidth: Number(e.target.value) }, true)}
                    className="w-full accent-indigo-600"
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] font-bold text-slate-700 flex justify-between">
                    <span>Circuit Opacity</span>
                    <span className="font-mono">{Math.round((currentConfig.circuitOpacity || 0.1) * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="40"
                    value={Math.round((currentConfig.circuitOpacity || 0.1) * 100)}
                    onChange={e => setCurrentConfig({ ...currentConfig, circuitOpacity: Number(e.target.value) / 100 }, true)}
                    className="w-full accent-indigo-600"
                  />
                </label>

                <label className="flex items-center justify-between pt-1 cursor-pointer">
                  <span className="font-bold text-slate-700">Show Tech Circuit Pattern</span>
                  <input
                    type="checkbox"
                    checked={currentConfig.showCircuitPattern}
                    onChange={e => setCurrentConfig({ ...currentConfig, showCircuitPattern: e.target.checked }, true)}
                    className="accent-indigo-600"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-bold text-slate-700">Show Curved Corporate Accents</span>
                  <input
                    type="checkbox"
                    checked={currentConfig.showCurvedAccents}
                    onChange={e => setCurrentConfig({ ...currentConfig, showCurvedAccents: e.target.checked }, true)}
                    className="accent-indigo-600"
                  />
                </label>
              </div>
            </div>
          )}

          {leftTab === 'versions' && (
            <div className="p-3 space-y-2 max-h-[480px] overflow-y-auto text-xs">
              {(activeTemplate?.version_history || []).length === 0 ? (
                <p className="text-slate-400 text-center py-8">Save the template to build version history.</p>
              ) : (
                [...(activeTemplate?.version_history || [])].reverse().map(ver => (
                  <div key={ver.version} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-indigo-700">Version {ver.version}</span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(ver.saved_at).toLocaleDateString()}
                      </span>
                    </div>
                    {ver.note && <p className="text-[11px] text-slate-600">{ver.note}</p>}
                    <button
                      type="button"
                      onClick={() => {
                        const f = JSON.parse(JSON.stringify(ver.front_design_configuration));
                        const b = JSON.parse(JSON.stringify(ver.back_design_configuration));
                        setFrontConfig(f);
                        setBackConfig(b);
                        pushHistory(f, b);
                        showToast(`Restored template layout from Version ${ver.version}. Click Save Template to persist.`);
                      }}
                      className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                    >
                      Restore this version
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* CENTER STAGE: LIVE INTERACTIVE CR80 CANVAS */}
        <div className="xl:col-span-6 bg-slate-100 rounded-3xl border border-slate-200 p-4 sm:p-5 space-y-4">
          {/* Front / Back Switcher & Live Preview Member Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex bg-white p-1 rounded-2xl border border-slate-200 shadow-2xs">
              <button
                type="button"
                onClick={() => {
                  setActiveSide('front');
                  setSelectedLayerId(null);
                }}
                className={`px-4 py-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                  activeSide === 'front' ? 'bg-[#06143F] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                FRONT SIDE
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveSide('back');
                  setSelectedLayerId(null);
                }}
                className={`px-4 py-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                  activeSide === 'back' ? 'bg-[#06143F] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                BACK SIDE (QR &amp; SIGNATURE)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={previewMemberId}
                onChange={e => setPreviewMemberId(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                title="Preview with real registered member"
              >
                {sampleMembers.length === 0 ? (
                  <option value="">Sample Member</option>
                ) : (
                  sampleMembers.slice(0, 40).map(m => (
                    <option key={m.id} value={m.id}>
                      Preview: {m.fullName}
                    </option>
                  ))
                )}
              </select>

              <select
                value={previewRoleKey}
                onChange={e => setPreviewRoleKey(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-indigo-700"
                title="Preview Role Badge"
              >
                {roles.filter(r => r.is_active).map(r => (
                  <option key={r.role_key} value={r.role_key}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Interactive CR80 Stage */}
          {previewMode ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  FRONT — 85.60 mm × 53.98 mm (CR80 Landscape)
                </p>
                <div className="max-w-xl mx-auto shadow-2xl rounded-2xl overflow-hidden">
                  <YaraIdCardRenderer side="front" config={frontConfig} data={livePreviewData} svgRef={frontSvgRef} />
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  BACK — 85.60 mm × 53.98 mm (Dynamic QR + Executive Director Signature)
                </p>
                <div className="max-w-xl mx-auto shadow-2xl rounded-2xl overflow-hidden">
                  <YaraIdCardRenderer side="back" config={backConfig} data={livePreviewData} svgRef={backSvgRef} />
                </div>
              </div>
            </div>
          ) : (
            <div className="overflow-auto py-3 flex justify-center">
              <div
                style={{ width: `${zoom}%`, maxWidth: '720px', minWidth: '320px' }}
                className="transition-all shadow-2xl rounded-2xl"
              >
                <YaraIdCardRenderer
                  side={activeSide}
                  config={currentConfig}
                  data={livePreviewData}
                  svgRef={activeSide === 'front' ? frontSvgRef : backSvgRef}
                  interactive
                  selectedLayerId={selectedLayerId}
                  onSelectLayer={setSelectedLayerId}
                  onUpdateLayer={handleUpdateLayer}
                  showSafeGuides={showSafeGuides}
                />
              </div>
              {/* Offscreen companion SVG so double-sided PDF export works immediately from either tab */}
              <div className="sr-only pointer-events-none" aria-hidden="true">
                {activeSide === 'front' ? (
                  <YaraIdCardRenderer side="back" config={backConfig} data={livePreviewData} svgRef={backSvgRef} />
                ) : (
                  <YaraIdCardRenderer side="front" config={frontConfig} data={livePreviewData} svgRef={frontSvgRef} />
                )}
              </div>
            </div>
          )}

          {/* Print & Export Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 text-xs">
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 font-semibold text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showSafeGuides}
                  onChange={e => setShowSafeGuides(e.target.checked)}
                  className="accent-indigo-600"
                />
                <span>Safe Print Guides</span>
              </label>
              <label className="flex items-center gap-1.5 font-semibold text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeBleed}
                  onChange={e => setIncludeBleed(e.target.checked)}
                  className="accent-indigo-600"
                />
                <span>2mm PVC Bleed &amp; Crop Marks</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = activeSide === 'front' ? frontSvgRef.current : backSvgRef.current;
                  if (target) exportIdCardPng(target, `YARA_ID_${activeSide}_${livePreviewData.memberId}.png`, currentConfig.backgroundColor);
                }}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>PNG ({activeSide})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (frontSvgRef.current && backSvgRef.current) {
                    exportIdCardDoubleSidedPdf(
                      frontSvgRef.current,
                      backSvgRef.current,
                      `YARA_ID_CR80_${livePreviewData.memberId}.pdf`,
                      { includeBleed, frontBg: frontConfig.backgroundColor, backBg: backConfig.backgroundColor }
                    );
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1 cursor-pointer"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                <span>300-DPI Double-Sided PDF</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (frontSvgRef.current && backSvgRef.current) {
                    printIdCardDoubleSided(frontSvgRef.current, backSvgRef.current, `YARA ID - ${livePreviewData.fullName}`);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: ELEMENT PROPERTIES INSPECTOR */}
        <div className="xl:col-span-3 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-4 max-h-[580px] overflow-y-auto text-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <Sliders className="w-4 h-4 text-indigo-600" />
            <h4 className="font-black text-slate-900">Element Inspector</h4>
          </div>

          {!selectedLayer ? (
            <div className="py-12 text-center text-slate-400 space-y-2">
              <p className="font-bold text-slate-600">Select any element on the card</p>
              <p className="text-[11px] leading-relaxed">
                Click any text, logo, photo, role badge, signature, or QR code on the canvas to drag, resize, or customize its typography and colors.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Layer Name</label>
                <input
                  type="text"
                  value={selectedLayer.name}
                  onChange={e => handleUpdateLayer(selectedLayer.id, { name: e.target.value }, true)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800"
                />
              </div>

              {/* Position & Dimensions */}
              <div className="grid grid-cols-2 gap-2">
                {(['x', 'y', 'width', 'height'] as const).map(dim => (
                  <label key={dim} className="block">
                    <span className="text-[10px] font-bold uppercase text-slate-500">{dim}</span>
                    <input
                      type="number"
                      value={selectedLayer[dim]}
                      onChange={e => handleUpdateLayer(selectedLayer.id, { [dim]: Number(e.target.value) }, true)}
                      className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-200 font-mono text-xs"
                    />
                  </label>
                ))}
              </div>

              {/* Text Controls */}
              {(selectedLayer.type === 'text' || selectedLayer.type === 'role_badge') && (
                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                      Text / Dynamic Binding
                    </label>
                    <textarea
                      rows={2}
                      value={selectedLayer.text || ''}
                      onChange={e => handleUpdateLayer(selectedLayer.id, { text: e.target.value }, true)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                    />
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {PLACEHOLDER_TOKENS.map(tok => (
                        <button
                          key={tok}
                          type="button"
                          onClick={() =>
                            handleUpdateLayer(selectedLayer.id, { text: (selectedLayer.text || '') + tok }, true)
                          }
                          className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-indigo-100 text-[9px] font-mono font-bold text-slate-600 cursor-pointer"
                        >
                          {tok}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Font Family</label>
                    <select
                      value={selectedLayer.fontFamily || FONT_OPTIONS[0].value}
                      onChange={e => handleUpdateLayer(selectedLayer.id, { fontFamily: e.target.value }, true)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                    >
                      {FONT_OPTIONS.map(f => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label>
                      <span className="text-[10px] font-bold uppercase text-slate-500">Font Size</span>
                      <input
                        type="number"
                        min="8"
                        max="84"
                        value={selectedLayer.fontSize || 18}
                        onChange={e => handleUpdateLayer(selectedLayer.id, { fontSize: Number(e.target.value) }, true)}
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-200 font-mono"
                      />
                    </label>
                    <label>
                      <span className="text-[10px] font-bold uppercase text-slate-500">Weight</span>
                      <select
                        value={String(selectedLayer.fontWeight || 700)}
                        onChange={e => handleUpdateLayer(selectedLayer.id, { fontWeight: Number(e.target.value) }, true)}
                        className="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-200"
                      >
                        <option value="400">Regular</option>
                        <option value="600">SemiBold</option>
                        <option value="700">Bold</option>
                        <option value="800">ExtraBold</option>
                        <option value="900">Black</option>
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(['left', 'center', 'right'] as const).map(al => (
                      <button
                        key={al}
                        type="button"
                        onClick={() => handleUpdateLayer(selectedLayer.id, { textAlign: al }, true)}
                        className={`py-1.5 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                          (selectedLayer.textAlign || 'left') === al
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {al}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Signature Specific Caption & Upload */}
              {selectedLayer.type === 'signature' && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase text-slate-500">Signatory Title</span>
                    <input
                      type="text"
                      value={selectedLayer.caption || 'EXECUTIVE DIRECTOR'}
                      onChange={e => handleUpdateLayer(selectedLayer.id, { caption: e.target.value }, true)}
                      className="w-full mt-0.5 px-3 py-1.5 rounded-lg border border-slate-200 font-bold"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => sigUploadRef.current?.click()}
                    className="w-full py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Signature PNG</span>
                  </button>
                </div>
              )}

              {/* Logo / Image Replacement */}
              {(selectedLayer.type === 'logo' || selectedLayer.type === 'image') && (
                <div className="pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() =>
                      selectedLayer.type === 'logo'
                        ? logoUploadRef.current?.click()
                        : layerImgUploadRef.current?.click()
                    }
                    className="w-full py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Replace Image</span>
                  </button>
                </div>
              )}

              {/* Colors & Opacity */}
              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                <label className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-500 block">Text / Primary</span>
                  <input
                    type="color"
                    value={selectedLayer.color || '#06143F'}
                    onChange={e => handleUpdateLayer(selectedLayer.id, { color: e.target.value }, true)}
                    className="w-8 h-8 rounded border border-slate-300 cursor-pointer"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-500 block">Fill / Bg</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="color"
                      value={selectedLayer.backgroundColor || '#FFFFFF'}
                      onChange={e => handleUpdateLayer(selectedLayer.id, { backgroundColor: e.target.value }, true)}
                      className="w-8 h-8 rounded border border-slate-300 cursor-pointer"
                    />
                    {selectedLayer.backgroundColor && (
                      <button
                        type="button"
                        onClick={() => handleUpdateLayer(selectedLayer.id, { backgroundColor: undefined }, true)}
                        className="text-[10px] text-red-500 font-bold cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-500 block">Border Color</span>
                  <input
                    type="color"
                    value={selectedLayer.borderColor || '#258BE8'}
                    onChange={e => handleUpdateLayer(selectedLayer.id, { borderColor: e.target.value }, true)}
                    className="w-8 h-8 rounded border border-slate-300 cursor-pointer"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-500 block">Border Width</span>
                  <input
                    type="number"
                    min="0"
                    max="12"
                    value={selectedLayer.borderWidth ?? 0}
                    onChange={e => handleUpdateLayer(selectedLayer.id, { borderWidth: Number(e.target.value) }, true)}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 font-mono"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[10px] font-bold text-slate-500 flex justify-between">
                  <span>Opacity</span>
                  <span className="font-mono">{Math.round((selectedLayer.opacity ?? 1) * 100)}%</span>
                </span>
                <input
                  type="range"
                  min="10"
                  max="100"
                  value={Math.round((selectedLayer.opacity ?? 1) * 100)}
                  onChange={e => handleUpdateLayer(selectedLayer.id, { opacity: Number(e.target.value) / 100 }, true)}
                  className="w-full accent-indigo-600"
                />
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
