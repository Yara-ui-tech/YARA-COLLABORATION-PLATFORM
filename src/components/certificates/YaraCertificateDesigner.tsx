import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Undo2,
  Redo2,
  Type,
  Square,
  Image as ImageIcon,
  Layers,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  ArrowUp,
  ArrowDown,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  Download,
  Printer,
  Save,
  Copy,
  Group,
  Ungroup,
  RefreshCw,
  CheckCircle2,
  Sparkles,
  FileText,
  ZoomIn,
  ZoomOut,
  ShieldCheck,
  Upload
} from 'lucide-react';
import {
  CERTIFICATE_CATEGORIES,
  CERTIFICATE_TITLE_PRESETS,
  CertificateCategoryId,
  CertificateDesignDocument,
  CertificateRecordStatus,
  DesignerLayer,
  ShapeVariant,
  YARA_BRAND_COLORS,
  YARA_OFFICIAL_DOMAIN,
  YaraCertificateRecord,
  YaraDesignerTemplate
} from '../../types/certificateDesigner';
import {
  YaraVectorCertificateRenderer,
  downloadCertificateSvgAsPdf,
  downloadCertificateSvgAsPng
} from './YaraVectorCertificateRenderer';
import {
  buildOfficialVerificationUrl,
  createDefaultYaraDesign,
  generateUniqueCertificateNumber,
  getCategoryMeta,
  saveDesignerTemplate,
  saveStudioCertificate
} from '../../services/yaraCertificateStudioService';

interface DesignerProps {
  initialRecord?: YaraCertificateRecord | null;
  initialTemplate?: YaraDesignerTemplate | null;
  onSavedRecord?: (rec: YaraCertificateRecord) => void;
  onSavedTemplate?: (tpl: YaraDesignerTemplate) => void;
  adminEmail?: string;
}

const FONT_FAMILIES = [
  { label: 'Classic Serif (Georgia)', value: "Georgia, 'Times New Roman', serif" },
  { label: 'Modern Sans (Inter)', value: "'Inter', 'Segoe UI', sans-serif" },
  { label: 'Editorial Serif (Garamond)', value: "'Garamond', Georgia, serif" },
  { label: 'Credential Mono (Consolas)', value: "'JetBrains Mono', Consolas, monospace" }
];

export const YaraCertificateDesigner: React.FC<DesignerProps> = ({
  initialRecord,
  initialTemplate,
  onSavedRecord,
  onSavedTemplate,
  adminEmail
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const uploadImgRef = useRef<HTMLInputElement>(null);
  const replaceAssetRef = useRef<HTMLInputElement>(null);

  const [category, setCategory] = useState<CertificateCategoryId>(
    initialRecord?.category || initialTemplate?.category || 'ai-for-educators'
  );
  const [certificateNumber, setCertificateNumber] = useState<string>(
    initialRecord?.certificate_number || ''
  );
  const [allowManualNumber, setAllowManualNumber] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState(initialRecord?.recipient_email || '');
  const [certStatus, setCertStatus] = useState<CertificateRecordStatus>(
    initialRecord?.status || 'valid'
  );
  const [isUnlocked, setIsUnlocked] = useState<boolean>(
    initialRecord ? initialRecord.is_unlocked : true
  );
  const [templateName, setTemplateName] = useState(
    initialTemplate?.name || 'Custom YARA Programme Template'
  );

  // Design document + Undo/Redo stack
  const [design, setDesign] = useState<CertificateDesignDocument>(() => {
    if (initialRecord?.design_json) return JSON.parse(JSON.stringify(initialRecord.design_json));
    if (initialTemplate?.design_json) return JSON.parse(JSON.stringify(initialTemplate.design_json));
    return createDefaultYaraDesign({
      category: initialRecord?.category || 'ai-for-educators',
      certificateNumber: initialRecord?.certificate_number,
      recipientName: initialRecord?.recipient_name,
      programmeSubtitle: initialRecord?.programme,
      achievement: initialRecord?.achievement,
      institution: initialRecord?.institution,
      province: initialRecord?.province,
      issueDate: initialRecord?.issue_date
    });
  });

  const [history, setHistory] = useState<CertificateDesignDocument[]>([]);
  const [future, setFuture] = useState<CertificateDesignDocument[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>(['layer-recipient-name']);
  const [zoom, setZoom] = useState<number>(1);
  const [busyExport, setBusyExport] = useState<'pdf' | 'png' | 'save' | 'tpl' | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  // Auto-generate unique certificate number if empty on mount
  useEffect(() => {
    if (!certificateNumber) {
      const meta = getCategoryMeta(category);
      generateUniqueCertificateNumber(meta.prefix).then(num => {
        setCertificateNumber(num);
        setDesign(prev => ({
          ...prev,
          layers: prev.layers.map(l => (l.type === 'credential_id' ? { ...l, text: num } : l))
        }));
      });
    }
  }, []);

  // Re-hydrate when initialRecord or initialTemplate changes
  useEffect(() => {
    if (initialRecord) {
      setCategory(initialRecord.category);
      setCertificateNumber(initialRecord.certificate_number);
      setRecipientEmail(initialRecord.recipient_email || '');
      setCertStatus(initialRecord.status);
      setIsUnlocked(initialRecord.is_unlocked);
      const nextDesign = initialRecord.design_json
        ? JSON.parse(JSON.stringify(initialRecord.design_json))
        : createDefaultYaraDesign({
            category: initialRecord.category,
            certificateNumber: initialRecord.certificate_number,
            certificateTitle: initialRecord.certificate_title,
            recipientName: initialRecord.recipient_name,
            programmeSubtitle: initialRecord.programme,
            achievement: initialRecord.achievement,
            institution: initialRecord.institution,
            province: initialRecord.province,
            issueDate: initialRecord.issue_date
          });
      setDesign(nextDesign);
      setHistory([]);
      setFuture([]);
    } else if (initialTemplate) {
      setCategory(initialTemplate.category);
      setTemplateName(initialTemplate.name);
      setDesign(JSON.parse(JSON.stringify(initialTemplate.design_json)));
      setHistory([]);
      setFuture([]);
    }
  }, [initialRecord?.id, initialTemplate?.id]);

  const commitDesign = useCallback(
    (updater: (prev: CertificateDesignDocument) => CertificateDesignDocument, pushHistory = true) => {
      setDesign(prev => {
        const next = updater(prev);
        if (pushHistory) {
          setHistory(h => [...h.slice(-39), prev]);
          setFuture([]);
        }
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistory(h => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setFuture(f => [design, ...f]);
      setDesign(previous);
      return h.slice(0, -1);
    });
  }, [design]);

  const handleRedo = useCallback(() => {
    setFuture(f => {
      if (f.length === 0) return f;
      const next = f[0];
      setHistory(h => [...h, design]);
      setDesign(next);
      return f.slice(1);
    });
  }, [design]);

  // Keyboard shortcuts (Ctrl+Z, Ctrl+Y, Delete)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo, handleRedo]);

  const primaryLayer =
    design.layers.find(l => l.id === selectedIds[0]) || null;

  const handleSelectLayer = (id: string | null, additive = false) => {
    if (!id) {
      setSelectedIds([]);
      return;
    }
    const clicked = design.layers.find(l => l.id === id);
    if (!additive && clicked?.groupId) {
      const groupMembers = design.layers.filter(l => l.groupId === clicked.groupId).map(l => l.id);
      setSelectedIds(groupMembers);
      return;
    }
    if (additive) {
      setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
    } else {
      setSelectedIds([id]);
    }
  };

  const handleUpdateLayer = (
    layerId: string,
    patch: Partial<DesignerLayer>,
    pushHistory = true
  ) => {
    commitDesign(
      prev => ({
        ...prev,
        layers: prev.layers.map(l => (l.id === layerId ? { ...l, ...patch } : l))
      }),
      pushHistory
    );
  };

  const handleMoveSelectedBy = (dx: number, dy: number, pushHistory = false) => {
    commitDesign(
      prev => ({
        ...prev,
        layers: prev.layers.map(l =>
          selectedIds.includes(l.id) && !l.locked
            ? { ...l, x: Math.round(l.x + dx), y: Math.round(l.y + dy) }
            : l
        )
      }),
      pushHistory
    );
  };

  const handleReorderLayer = (layerId: string, direction: 'up' | 'down') => {
    commitDesign(prev => {
      const idx = prev.layers.findIndex(l => l.id === layerId);
      if (idx < 0) return prev;
      const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= prev.layers.length) return prev;
      const next = [...prev.layers];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return { ...prev, layers: next };
    });
  };

  const handleDeleteLayer = (layerId: string) => {
    commitDesign(prev => ({
      ...prev,
      layers: prev.layers.filter(l => l.id !== layerId)
    }));
    setSelectedIds(prev => prev.filter(x => x !== layerId));
  };

  const handleDuplicateLayer = (layer: DesignerLayer) => {
    const copy: DesignerLayer = {
      ...JSON.parse(JSON.stringify(layer)),
      id: `layer_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: `${layer.name} Copy`,
      x: layer.x + 20,
      y: layer.y + 20,
      locked: false,
      bindingKey: undefined
    };
    commitDesign(prev => ({ ...prev, layers: [...prev.layers, copy] }));
    setSelectedIds([copy.id]);
  };

  const handleAddText = () => {
    const id = `layer_text_${Date.now()}`;
    const newLayer: DesignerLayer = {
      id,
      name: 'Custom Text',
      type: 'text',
      visible: true,
      locked: false,
      x: 360,
      y: 420,
      width: 400,
      height: 40,
      opacity: 1,
      text: 'Custom Certificate Text',
      fontFamily: "'Inter', sans-serif",
      fontSize: 20,
      fontWeight: 700,
      textAlign: 'center',
      color: YARA_BRAND_COLORS.deepNavy
    };
    commitDesign(prev => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedIds([id]);
  };

  const handleAddShape = (variant: ShapeVariant) => {
    const id = `layer_shape_${Date.now()}`;
    const newLayer: DesignerLayer = {
      id,
      name: `Decorative ${variant.charAt(0).toUpperCase() + variant.slice(1)}`,
      type: 'shape',
      shapeVariant: variant,
      visible: true,
      locked: false,
      x: 420,
      y: 350,
      width: variant === 'circle' ? 90 : 260,
      height: variant === 'line' ? 12 : variant === 'circle' ? 90 : 44,
      opacity: 1,
      backgroundColor: variant === 'line' ? 'transparent' : 'rgba(217, 165, 43, 0.14)',
      borderColor: YARA_BRAND_COLORS.metallicGold,
      borderWidth: 2
    };
    commitDesign(prev => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedIds([id]);
  };

  const handleUploadNewImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const dataUrl = String(ev.target?.result || '');
      if (!dataUrl) return;
      const id = `layer_img_${Date.now()}`;
      const newLayer: DesignerLayer = {
        id,
        name: file.name.slice(0, 28),
        type: 'image',
        visible: true,
        locked: false,
        x: 480,
        y: 300,
        width: 140,
        height: 140,
        opacity: 1,
        imageUrl: dataUrl,
        preserveAspectRatio: true
      };
      commitDesign(prev => ({ ...prev, layers: [...prev.layers, newLayer] }));
      setSelectedIds([id]);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleReplaceSelectedAsset = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !primaryLayer || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const dataUrl = String(ev.target?.result || '');
      if (dataUrl) {
        handleUpdateLayer(primaryLayer.id, { imageUrl: dataUrl });
        notify('Image asset updated!');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAlign = (mode: 'left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom') => {
    if (selectedIds.length === 0) return;
    commitDesign(prev => ({
      ...prev,
      layers: prev.layers.map(l => {
        if (!selectedIds.includes(l.id) || l.locked) return l;
        switch (mode) {
          case 'left':
            return { ...l, x: 56 };
          case 'centerH':
            return { ...l, x: Math.round((prev.canvasWidth - l.width) / 2) };
          case 'right':
            return { ...l, x: prev.canvasWidth - l.width - 56 };
          case 'top':
            return { ...l, y: 48 };
          case 'centerV':
            return { ...l, y: Math.round((prev.canvasHeight - l.height) / 2) };
          case 'bottom':
            return { ...l, y: prev.canvasHeight - l.height - 48 };
          default:
            return l;
        }
      })
    }));
  };

  const handleGroupToggle = (action: 'group' | 'ungroup') => {
    if (selectedIds.length === 0) return;
    const newGroupId = `grp_${Date.now()}`;
    commitDesign(prev => ({
      ...prev,
      layers: prev.layers.map(l =>
        selectedIds.includes(l.id)
          ? { ...l, groupId: action === 'group' ? newGroupId : undefined }
          : l
      )
    }));
    notify(action === 'group' ? 'Selected elements grouped!' : 'Elements ungrouped.');
  };

  const handleCategorySwitch = (nextCat: CertificateCategoryId) => {
    setCategory(nextCat);
    const meta = getCategoryMeta(nextCat);
    // For AI for Educators, hide school/institution layer by default as requested
    commitDesign(prev => ({
      ...prev,
      layers: prev.layers.map(l =>
        l.bindingKey === 'institutionLine'
          ? { ...l, visible: !meta.hideInstitutionByDefault }
          : l
      )
    }));
  };

  const handleGenerateNewId = async () => {
    const meta = getCategoryMeta(category);
    const nextNum = await generateUniqueCertificateNumber(meta.prefix);
    setCertificateNumber(nextNum);
    commitDesign(prev => ({
      ...prev,
      layers: prev.layers.map(l => (l.type === 'credential_id' ? { ...l, text: nextNum } : l))
    }));
    notify(`Generated unique Credential ID: ${nextNum}`);
  };

  const handleSaveCertificate = async () => {
    setBusyExport('save');
    try {
      const getVal = (key: DesignerLayer['bindingKey'], fallback: string) =>
        design.layers.find(l => l.bindingKey === key)?.text?.trim() || fallback;

      const rawInst = design.layers.find(l => l.bindingKey === 'institutionLine');
      let institution = '';
      let province = '';
      if (rawInst?.visible && rawInst.text) {
        const cleaned = rawInst.text.replace(/^Representing:\s*/i, '').trim();
        const m = cleaned.match(/^(.*?)\s*\((.*?)\)$/);
        if (m) {
          institution = m[1].trim();
          province = m[2].trim();
        } else {
          institution = cleaned;
        }
      }

      const rawDate = getVal('issueDate', '').replace(/^Issued:\s*/i, '').trim() ||
        new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

      const finalNum =
        certificateNumber.trim() ||
        (await generateUniqueCertificateNumber(getCategoryMeta(category).prefix));

      const syncedDesign: CertificateDesignDocument = {
        ...design,
        layers: design.layers.map(l =>
          l.type === 'credential_id' ? { ...l, text: finalNum } : l
        )
      };

      const saved = await saveStudioCertificate({
        id: initialRecord?.id,
        certificate_number: finalNum,
        recipient_name: getVal('recipientName', 'Recipient Name'),
        recipient_email: recipientEmail.trim() || undefined,
        institution: institution || undefined,
        province: province || undefined,
        programme: getVal('programmeSubtitle', 'YARA Programme'),
        category,
        certificate_title: getVal('certificateTitle', 'CERTIFICATE OF COMPLETION'),
        achievement: getVal('achievementBadge', 'Distinction'),
        issue_date: rawDate,
        status: certStatus,
        is_unlocked: isUnlocked,
        template_id: initialTemplate?.id,
        design_json: syncedDesign,
        created_by: adminEmail,
        created_at: initialRecord?.created_at
      });

      setCertificateNumber(saved.certificate_number);
      onSavedRecord?.(saved);
      notify(`Certificate ${saved.certificate_number} saved to database!`);
    } catch (err: any) {
      alert(err?.message || 'Failed to save certificate.');
    } finally {
      setBusyExport(null);
    }
  };

  const handleSaveAsTemplate = async () => {
    const name = window.prompt('Enter reusable template name:', templateName);
    if (!name || !name.trim()) return;
    setBusyExport('tpl');
    try {
      const meta = getCategoryMeta(category);
      const saved = await saveDesignerTemplate({
        id: initialTemplate?.id || `tpl_${Date.now()}`,
        name: name.trim(),
        category,
        programme_code: meta.prefix,
        description: `Reusable YARA ${meta.label} template`,
        design_json: design,
        created_at: initialTemplate?.created_at || new Date().toISOString()
      });
      setTemplateName(saved.name);
      onSavedTemplate?.(saved);
      notify(`Template "${saved.name}" saved!`);
    } finally {
      setBusyExport(null);
    }
  };

  const handleExportPdf = async () => {
    if (!svgRef.current) return;
    setBusyExport('pdf');
    try {
      const recName =
        design.layers.find(l => l.bindingKey === 'recipientName')?.text?.replace(/[^a-zA-Z0-9]/g, '_') ||
        'YARA';
      await downloadCertificateSvgAsPdf(svgRef.current, `${certificateNumber || 'YARA'}_${recName}.pdf`);
      notify('300 DPI A4 Landscape PDF downloaded!');
    } catch (e) {
      console.error(e);
      alert('PDF export failed. Try Print instead.');
    } finally {
      setBusyExport(null);
    }
  };

  const handleExportPng = async () => {
    if (!svgRef.current) return;
    setBusyExport('png');
    try {
      await downloadCertificateSvgAsPng(svgRef.current, `${certificateNumber || 'YARA_Certificate'}.png`);
      notify('High-resolution PNG downloaded!');
    } finally {
      setBusyExport(null);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-4">
      {/* Hidden File Inputs */}
      <input ref={uploadImgRef} type="file" accept="image/*" className="hidden" onChange={handleUploadNewImage} />
      <input ref={replaceAssetRef} type="file" accept="image/*" className="hidden" onChange={handleReplaceSelectedAsset} />

      {/* Top Designer Toolbar */}
      <div className="bg-slate-900 text-white rounded-2xl p-3 sm:p-4 border border-slate-800 shadow-lg flex flex-wrap items-center justify-between gap-2.5 print:hidden">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 transition cursor-pointer"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 transition cursor-pointer"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <div className="h-5 w-px bg-slate-700 mx-1" />

          <button
            type="button"
            onClick={handleAddText}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Type className="w-3.5 h-3.5 text-cyan-400" />
            <span>Add Text</span>
          </button>
          <button
            type="button"
            onClick={() => handleAddShape('rect')}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 text-amber-400" />
            <span>Shape</span>
          </button>
          <button
            type="button"
            onClick={() => uploadImgRef.current?.click()}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
            <span>Image</span>
          </button>

          <div className="h-5 w-px bg-slate-700 mx-1" />

          <button
            type="button"
            onClick={() => handleGroupToggle('group')}
            disabled={selectedIds.length < 2}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
            title="Group Selected Elements (Shift+Click)"
          >
            <Group className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleGroupToggle('ungroup')}
            disabled={selectedIds.length === 0}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
            title="Ungroup Selected"
          >
            <Ungroup className="w-4 h-4" />
          </button>

          <div className="h-5 w-px bg-slate-700 mx-1 hidden sm:block" />

          {/* Alignment Tools */}
          <div className="hidden sm:flex items-center gap-1">
            <button type="button" onClick={() => handleAlign('left')} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer" title="Align Left"><AlignLeft className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => handleAlign('centerH')} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer" title="Center Horizontally"><AlignCenter className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => handleAlign('right')} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer" title="Align Right"><AlignRight className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => handleAlign('top')} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer" title="Align Top"><AlignStartVertical className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => handleAlign('centerV')} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer" title="Center Vertically"><AlignCenterVertical className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => handleAlign('bottom')} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer" title="Align Bottom"><AlignEndVertical className="w-3.5 h-3.5" /></button>
          </div>
        </div>

        {/* Right Export & Save Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleSaveAsTemplate}
            disabled={busyExport !== null}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Save Template</span>
          </button>
          <button
            type="button"
            onClick={handleSaveCertificate}
            disabled={busyExport !== null}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-md"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{busyExport === 'save' ? 'Saving...' : 'Save Certificate'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={busyExport !== null}
            className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{busyExport === 'pdf' ? 'Exporting...' : '300 DPI PDF'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            disabled={busyExport !== null}
            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PNG</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title="Print A4 Landscape"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2 print:hidden">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Certificate Metadata Quick Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 md:grid-cols-5 gap-3 text-xs print:hidden">
        <div>
          <label className="font-bold text-slate-600 block mb-1">Programme Category</label>
          <select
            value={category}
            onChange={e => handleCategorySwitch(e.target.value as CertificateCategoryId)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 font-bold text-slate-900"
          >
            {CERTIFICATE_CATEGORIES.map(c => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="font-bold text-slate-600 block mb-1">Certificate Title Preset</label>
          <select
            value={
              design.layers.find(l => l.bindingKey === 'certificateTitle')?.text ||
              'CERTIFICATE OF COMPLETION'
            }
            onChange={e => {
              const titleLayer = design.layers.find(l => l.bindingKey === 'certificateTitle');
              if (titleLayer) handleUpdateLayer(titleLayer.id, { text: e.target.value });
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 font-bold text-slate-900"
          >
            {CERTIFICATE_TITLE_PRESETS.map(p => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="font-bold text-slate-600 flex items-center justify-between mb-1">
            <span>Credential ID</span>
            <button
              type="button"
              onClick={() => setAllowManualNumber(!allowManualNumber)}
              className="text-[10px] text-blue-600 hover:underline cursor-pointer"
            >
              {allowManualNumber ? 'Lock Auto' : 'Manual Override'}
            </button>
          </label>
          <div className="flex gap-1">
            <input
              type="text"
              readOnly={!allowManualNumber}
              value={certificateNumber}
              onChange={e => {
                const v = e.target.value.toUpperCase();
                setCertificateNumber(v);
                commitDesign(
                  prev => ({
                    ...prev,
                    layers: prev.layers.map(l =>
                      l.type === 'credential_id' ? { ...l, text: v } : l
                    )
                  }),
                  false
                );
              }}
              className={`w-full px-2.5 py-2 rounded-xl border font-mono font-bold text-[11px] ${
                allowManualNumber
                  ? 'bg-white border-blue-400 text-slate-900'
                  : 'bg-slate-100 border-slate-200 text-slate-700 cursor-not-allowed'
              }`}
            />
            <button
              type="button"
              onClick={handleGenerateNewId}
              className="p-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 cursor-pointer shrink-0"
              title="Auto-generate next unique serial"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div>
          <label className="font-bold text-slate-600 block mb-1">Recipient Email (Optional)</label>
          <input
            type="email"
            value={recipientEmail}
            onChange={e => setRecipientEmail(e.target.value)}
            placeholder="recipient@example.com"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="font-bold text-slate-600 block mb-1">Status</label>
            <select
              value={certStatus}
              onChange={e => setCertStatus(e.target.value as CertificateRecordStatus)}
              className="w-full px-2 py-2 rounded-xl border border-slate-300 bg-slate-50 font-bold text-slate-900"
            >
              <option value="valid">Valid</option>
              <option value="revoked">Revoked</option>
              <option value="expired">Expired</option>
            </select>
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">Access</label>
            <button
              type="button"
              onClick={() => setIsUnlocked(!isUnlocked)}
              className={`w-full py-2 rounded-xl font-bold flex items-center justify-center gap-1 cursor-pointer border ${
                isUnlocked
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              {isUnlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{isUnlocked ? 'Unlocked' : 'Locked'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main 3-Column Visual Studio: Layers | Live SVG Canvas | Properties Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: LAYERS PANEL */}
        <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden print:hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-black text-slate-800 uppercase tracking-wider">
              <Layers className="w-4 h-4 text-blue-600" />
              <span>Layers ({design.layers.length})</span>
            </div>
            <span className="text-[10px] text-slate-400 font-semibold">Shift+Click multi-select</span>
          </div>

          <div className="max-h-[560px] overflow-y-auto divide-y divide-slate-100">
            {[...design.layers].reverse().map(layer => {
              const selected = selectedIds.includes(layer.id);
              return (
                <div
                  key={layer.id}
                  onClick={e => handleSelectLayer(layer.id, e.shiftKey)}
                  className={`px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer transition ${
                    selected ? 'bg-blue-50 text-blue-950 font-bold' : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        selected ? 'bg-blue-600' : layer.visible ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                    />
                    <span className="truncate">{layer.name}</span>
                    {layer.groupId && (
                      <span className="px-1 py-0.5 rounded bg-purple-100 text-purple-700 text-[9px] font-bold">
                        GRP
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0" onClick={e => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => handleReorderLayer(layer.id, 'up')}
                      className="p-1 text-slate-400 hover:text-slate-800 cursor-pointer"
                      title="Bring Forward"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReorderLayer(layer.id, 'down')}
                      className="p-1 text-slate-400 hover:text-slate-800 cursor-pointer"
                      title="Send Backward"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateLayer(layer.id, { visible: !layer.visible })}
                      className={`p-1 cursor-pointer ${layer.visible ? 'text-slate-500 hover:text-slate-900' : 'text-red-400'}`}
                      title={layer.visible ? 'Hide Layer' : 'Show Layer'}
                    >
                      {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateLayer(layer.id, { locked: !layer.locked })}
                      className={`p-1 cursor-pointer ${layer.locked ? 'text-amber-600' : 'text-slate-400 hover:text-slate-800'}`}
                      title={layer.locked ? 'Unlock Layer' : 'Lock Layer'}
                    >
                      {layer.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* CENTER COLUMN: LIVE INTERACTIVE A4 LANDSCAPE CANVAS */}
        <div className="xl:col-span-6 bg-slate-200/80 rounded-2xl border border-slate-300 p-3 sm:p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 print:hidden">
            <span>A4 Landscape (1122 × 793 • 300 DPI Export Ready)</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoom(z => Math.max(0.6, +(z - 0.1).toFixed(1)))}
                className="p-1 rounded bg-white border border-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="w-10 text-center">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom(z => Math.min(1.3, +(z + 0.1).toFixed(1)))}
                className="p-1 rounded bg-white border border-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-auto flex justify-center items-start py-1">
            <div
              id="yara-designer-print-canvas"
              style={{ width: `${zoom * 100}%`, maxWidth: '1000px', transition: 'width 120ms ease' }}
            >
              <YaraVectorCertificateRenderer
                svgRef={svgRef}
                design={design}
                certificateNumber={certificateNumber}
                interactive={true}
                selectedLayerIds={selectedIds}
                onSelectLayer={handleSelectLayer}
                onUpdateLayer={handleUpdateLayer}
                onMoveSelectedBy={handleMoveSelectedBy}
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px] text-slate-500 print:hidden">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Live QR Verification: <strong className="font-mono text-slate-700">{buildOfficialVerificationUrl(certificateNumber || 'YARA-AI-EDU-2026-0001')}</strong>
            </span>
            <span>Drag elements directly on canvas</span>
          </div>
        </div>

        {/* RIGHT COLUMN: PROPERTIES INSPECTOR */}
        <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden print:hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-black text-slate-800 uppercase tracking-wider truncate">
              {primaryLayer ? primaryLayer.name : 'Canvas Settings'}
            </span>
            {primaryLayer && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleDuplicateLayer(primaryLayer)}
                  className="p-1 text-slate-500 hover:text-blue-600 cursor-pointer"
                  title="Duplicate Layer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteLayer(primaryLayer.id)}
                  className="p-1 text-slate-500 hover:text-red-600 cursor-pointer"
                  title="Delete Layer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="p-4 space-y-4 max-h-[560px] overflow-y-auto text-xs">
            {!primaryLayer ? (
              <div className="space-y-3">
                <p className="text-slate-500">Select any element on the certificate or in the Layers panel to edit its typography, colour, size, position, or watermark pattern.</p>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Canvas Background Colour</label>
                  <input
                    type="color"
                    value={design.backgroundColor}
                    onChange={e => commitDesign(prev => ({ ...prev, backgroundColor: e.target.value }))}
                    className="w-full h-9 rounded-lg border border-slate-300 cursor-pointer"
                  />
                </div>
              </div>
            ) : (
              <>
                {/* Layer Name */}
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Layer Label</label>
                  <input
                    type="text"
                    value={primaryLayer.name}
                    onChange={e => handleUpdateLayer(primaryLayer.id, { name: e.target.value }, false)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 font-semibold"
                  />
                </div>

                {/* MICROTEXT WATERMARK CONTROLS */}
                {primaryLayer.type === 'microtext_watermark' && primaryLayer.watermark && (
                  <div className="space-y-3 p-3 rounded-xl bg-blue-50/70 border border-blue-200">
                    <div className="font-black text-[11px] text-blue-900 uppercase">Microtext Security Pattern</div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Primary Wording</label>
                      <input
                        type="text"
                        value={primaryLayer.watermark.primaryText}
                        onChange={e =>
                          handleUpdateLayer(primaryLayer.id, {
                            watermark: { ...primaryLayer.watermark!, primaryText: e.target.value }
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Secondary Wording</label>
                      <input
                        type="text"
                        value={primaryLayer.watermark.secondaryText}
                        onChange={e =>
                          handleUpdateLayer(primaryLayer.id, {
                            watermark: { ...primaryLayer.watermark!, secondaryText: e.target.value }
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Font Size ({primaryLayer.watermark.fontSize}px)</label>
                        <input
                          type="range"
                          min={5}
                          max={16}
                          step={0.5}
                          value={primaryLayer.watermark.fontSize}
                          onChange={e =>
                            handleUpdateLayer(primaryLayer.id, {
                              watermark: { ...primaryLayer.watermark!, fontSize: Number(e.target.value) }
                            })
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Text Colour</label>
                        <input
                          type="color"
                          value={primaryLayer.watermark.color}
                          onChange={e =>
                            handleUpdateLayer(primaryLayer.id, {
                              watermark: { ...primaryLayer.watermark!, color: e.target.value }
                            })
                          }
                          className="w-full h-7 rounded border border-slate-300"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">
                        Opacity ({Math.round(primaryLayer.watermark.opacity * 100)}%)
                      </label>
                      <input
                        type="range"
                        min={0.02}
                        max={0.22}
                        step={0.01}
                        value={primaryLayer.watermark.opacity}
                        onChange={e =>
                          handleUpdateLayer(primaryLayer.id, {
                            watermark: { ...primaryLayer.watermark!, opacity: Number(e.target.value) }
                          })
                        }
                        className="w-full accent-blue-600"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">
                        Rotation Angle ({primaryLayer.watermark.angle}°)
                      </label>
                      <input
                        type="range"
                        min={-45}
                        max={45}
                        step={1}
                        value={primaryLayer.watermark.angle}
                        onChange={e =>
                          handleUpdateLayer(primaryLayer.id, {
                            watermark: { ...primaryLayer.watermark!, angle: Number(e.target.value) }
                          })
                        }
                        className="w-full accent-blue-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Spacing X ({primaryLayer.watermark.spacingX})</label>
                        <input
                          type="range"
                          min={140}
                          max={420}
                          value={primaryLayer.watermark.spacingX}
                          onChange={e =>
                            handleUpdateLayer(primaryLayer.id, {
                              watermark: { ...primaryLayer.watermark!, spacingX: Number(e.target.value) }
                            })
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Spacing Y ({primaryLayer.watermark.spacingY})</label>
                        <input
                          type="range"
                          min={20}
                          max={90}
                          value={primaryLayer.watermark.spacingY}
                          onChange={e =>
                            handleUpdateLayer(primaryLayer.id, {
                              watermark: { ...primaryLayer.watermark!, spacingY: Number(e.target.value) }
                            })
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Pattern Density ({primaryLayer.watermark.density}x)</label>
                      <input
                        type="range"
                        min={0.6}
                        max={1.8}
                        step={0.1}
                        value={primaryLayer.watermark.density}
                        onChange={e =>
                          handleUpdateLayer(primaryLayer.id, {
                            watermark: { ...primaryLayer.watermark!, density: Number(e.target.value) }
                          })
                        }
                        className="w-full accent-blue-600"
                      />
                    </div>
                  </div>
                )}

                {/* DIRECT TEXT EDITOR */}
                {['text', 'award_ribbon', 'achievement_badge'].includes(primaryLayer.type) && (
                  <div className="space-y-2.5">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Text Content</label>
                      <textarea
                        rows={primaryLayer.bindingKey === 'signatoryDetails' ? 3 : 2}
                        value={primaryLayer.text || ''}
                        onChange={e => handleUpdateLayer(primaryLayer.id, { text: e.target.value }, false)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Font Family</label>
                        <select
                          value={primaryLayer.fontFamily || FONT_FAMILIES[1].value}
                          onChange={e => handleUpdateLayer(primaryLayer.id, { fontFamily: e.target.value })}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px]"
                        >
                          {FONT_FAMILIES.map(f => (
                            <option key={f.value} value={f.value}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Font Size</label>
                        <input
                          type="number"
                          min={8}
                          max={110}
                          value={primaryLayer.fontSize || 18}
                          onChange={e => handleUpdateLayer(primaryLayer.id, { fontSize: Number(e.target.value) })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Text Color</label>
                        <input
                          type="color"
                          value={primaryLayer.color || YARA_BRAND_COLORS.deepNavy}
                          onChange={e => handleUpdateLayer(primaryLayer.id, { color: e.target.value })}
                          className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Style</label>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateLayer(primaryLayer.id, {
                              fontStyle: primaryLayer.fontStyle === 'italic' ? 'normal' : 'italic'
                            })
                          }
                          className={`w-full py-1.5 rounded-lg border font-serif italic font-bold cursor-pointer ${
                            primaryLayer.fontStyle === 'italic'
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-slate-50 border-slate-300 text-slate-700'
                          }`}
                        >
                          Italic
                        </button>
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Weight</label>
                        <select
                          value={String(primaryLayer.fontWeight || 700)}
                          onChange={e => handleUpdateLayer(primaryLayer.id, { fontWeight: Number(e.target.value) })}
                          className="w-full px-1.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        >
                          <option value="400">Regular</option>
                          <option value="600">SemiBold</option>
                          <option value="700">Bold</option>
                          <option value="800">ExtraBold</option>
                          <option value="900">Black</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* VERIFY BLOCK EDITOR */}
                {primaryLayer.type === 'verify_block' && (
                  <div className="space-y-2.5">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Heading</label>
                      <input
                        type="text"
                        value={primaryLayer.verifyHeading || 'VERIFY'}
                        onChange={e => handleUpdateLayer(primaryLayer.id, { verifyHeading: e.target.value }, false)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Subtext</label>
                      <input
                        type="text"
                        value={primaryLayer.verifySubtext || 'Scan the QR Code or visit:'}
                        onChange={e => handleUpdateLayer(primaryLayer.id, { verifySubtext: e.target.value }, false)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Display Domain</label>
                      <input
                        type="text"
                        value={primaryLayer.verifyUrlLabel || YARA_OFFICIAL_DOMAIN}
                        onChange={e => handleUpdateLayer(primaryLayer.id, { verifyUrlLabel: e.target.value }, false)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 font-bold"
                      />
                    </div>
                  </div>
                )}

                {/* LOGO / SIGNATURE / IMAGE REPLACEMENT */}
                {['logo', 'signature_image', 'image'].includes(primaryLayer.type) && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <button
                      type="button"
                      onClick={() => replaceAssetRef.current?.click()}
                      className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload / Replace Image (PNG)</span>
                    </button>
                    <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={primaryLayer.preserveAspectRatio !== false}
                        onChange={e =>
                          handleUpdateLayer(primaryLayer.id, { preserveAspectRatio: e.target.checked })
                        }
                      />
                      <span>Preserve Original Aspect Ratio</span>
                    </label>
                  </div>
                )}

                {/* COLORS & BORDERS FOR SHAPES, BORDERS, BADGES, RIBBONS, QR */}
                {['outer_border', 'corner_ribbons', 'guilloche_texture', 'award_ribbon', 'achievement_badge', 'credential_id', 'qr_code', 'shape', 'logo'].includes(primaryLayer.type) && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Primary / Fill</label>
                      <input
                        type="color"
                        value={primaryLayer.backgroundColor || primaryLayer.color || YARA_BRAND_COLORS.royalBlue}
                        onChange={e =>
                          handleUpdateLayer(primaryLayer.id, {
                            backgroundColor: e.target.value,
                            color: ['corner_ribbons', 'guilloche_texture'].includes(primaryLayer.type)
                              ? e.target.value
                              : primaryLayer.color
                          })
                        }
                        className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Border / Gold Accent</label>
                      <input
                        type="color"
                        value={primaryLayer.borderColor || primaryLayer.secondaryColor || YARA_BRAND_COLORS.metallicGold}
                        onChange={e =>
                          handleUpdateLayer(primaryLayer.id, {
                            borderColor: e.target.value,
                            secondaryColor: e.target.value
                          })
                        }
                        className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                      />
                    </div>
                    {['outer_border', 'achievement_badge', 'credential_id', 'qr_code', 'shape'].includes(primaryLayer.type) && (
                      <div className="col-span-2">
                        <label className="font-bold text-slate-700 block mb-1">
                          Border Thickness ({primaryLayer.borderWidth || 2}px)
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={12}
                          step={0.5}
                          value={primaryLayer.borderWidth ?? 2}
                          onChange={e => handleUpdateLayer(primaryLayer.id, { borderWidth: Number(e.target.value) })}
                          className="w-full accent-blue-600"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* POSITION, SIZE, OPACITY */}
                <div className="pt-2 border-t border-slate-200 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-bold text-slate-600 block mb-0.5">X Position</label>
                      <input
                        type="number"
                        value={Math.round(primaryLayer.x)}
                        onChange={e => handleUpdateLayer(primaryLayer.id, { x: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-600 block mb-0.5">Y Position</label>
                      <input
                        type="number"
                        value={Math.round(primaryLayer.y)}
                        onChange={e => handleUpdateLayer(primaryLayer.id, { y: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-600 block mb-0.5">Width</label>
                      <input
                        type="number"
                        min={10}
                        value={Math.round(primaryLayer.width)}
                        onChange={e => handleUpdateLayer(primaryLayer.id, { width: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-600 block mb-0.5">Height</label>
                      <input
                        type="number"
                        min={10}
                        value={Math.round(primaryLayer.height)}
                        onChange={e => handleUpdateLayer(primaryLayer.id, { height: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-slate-600 block mb-1">
                      Layer Opacity ({Math.round((primaryLayer.opacity ?? 1) * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={primaryLayer.opacity ?? 1}
                      onChange={e => handleUpdateLayer(primaryLayer.id, { opacity: Number(e.target.value) })}
                      className="w-full accent-blue-600"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Strict 1-page A4 Landscape Print Styles */}
      <style>{`
        @page { size: A4 landscape; margin: 0mm; }
        @media print {
          body * { visibility: hidden !important; }
          #yara-designer-print-canvas, #yara-designer-print-canvas * { visibility: visible !important; }
          #yara-designer-print-canvas {
            position: fixed !important;
            inset: 0 !important;
            width: 100vw !important;
            height: 100vh !important;
            max-width: 100vw !important;
          }
        }
      `}</style>
    </div>
  );
};
