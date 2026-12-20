import React, { useEffect, useState } from 'react';
import { useAuth } from '../components/AuthContext';
import { supabase } from '../lib/supabase';
import { Briefcase, Plus, Trash2, ExternalLink, Tag, TrendingUp, Loader2, X, Image as ImageIcon, AlertCircle, CheckCircle2, Edit3 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import PlaceholderImage from '../components/PlaceholderImage';
import { ASSETS } from '../constants/assets';

export default function Projects() {
  const { user, profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const [projects, setProjects] = useState<any[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [editingProject, setEditingProject] = useState<any | null>(null);
  const [selectedProject, setSelectedProject] = useState<any | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    imageUrl: '',
    tags: '',
    progress: 0,
  });

  const fetchProjects = async () => {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (error) {
      console.error('Error fetching projects:', error);
      setStatusMessage({ type: 'error', text: error.message || 'Unable to load community projects.' });
    } else {
      setProjects(data || []);
    }
    setInitialLoading(false);
  };

  useEffect(() => {
    fetchProjects();

    let projectsSubscription: any = null;
    try {
      const topic = `projects_showcase_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      projectsSubscription = supabase
        .channel(topic)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, () => {
          fetchProjects();
        })
        .subscribe();
    } catch {}

    return () => {
      if (projectsSubscription) {
        try { supabase.removeChannel(projectsSubscription); } catch {}
      }
    };
  }, []);

  const openCreateModal = () => {
    setEditingProject(null);
    setFormData({ title: '', description: '', imageUrl: '', tags: '', progress: 0 });
    setStatusMessage(null);
    setIsAdding(true);
  };

  const openEditModal = (project: any) => {
    setEditingProject(project);
    setFormData({
      title: project.title || '',
      description: project.description || '',
      imageUrl: project.image_url || '',
      tags: Array.isArray(project.tags) ? project.tags.join(', ') : '',
      progress: Number(project.progress) || 0,
    });
    setStatusMessage(null);
    setIsAdding(true);
  };

  const canModifyProject = (project: any) => Boolean(user && (user.id === project.owner_id || isAdmin));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setStatusMessage({ type: 'error', text: 'Please sign in first to showcase or edit a project.' });
      return;
    }

    const boundedProgress = Math.max(0, Math.min(100, Number(formData.progress) || 0));
    const parsedTags = formData.tags.split(',').map(tag => tag.trim()).filter(Boolean);

    setLoading(true);
    setStatusMessage(null);
    try {
      if (editingProject) {
        if (!canModifyProject(editingProject)) {
          throw new Error('Only the project owner or an administrator can update this project.');
        }
        const { error } = await supabase
          .from('projects')
          .update({
            title: formData.title.trim(),
            description: formData.description.trim(),
            image_url: formData.imageUrl.trim() || null,
            tags: parsedTags,
            progress: boundedProgress,
          })
          .eq('id', editingProject.id);
        if (error) throw error;
        setStatusMessage({ type: 'success', text: 'Project updated successfully.' });
      } else {
        const { error } = await supabase.from('projects').insert({
          owner_id: user.id,
          owner_name: profile?.display_name || 'Member',
          title: formData.title.trim(),
          description: formData.description.trim(),
          image_url: formData.imageUrl.trim() || null,
          tags: parsedTags,
          progress: boundedProgress,
        });
        if (error) throw error;
        setStatusMessage({ type: 'success', text: 'Project added to the YARIA showcase!' });
      }
      setIsAdding(false);
      setEditingProject(null);
      setFormData({ title: '', description: '', imageUrl: '', tags: '', progress: 0 });
      await fetchProjects();
    } catch (error: any) {
      console.error('Error saving project:', error);
      setStatusMessage({ type: 'error', text: error?.message || 'Unable to save project.' });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (project: any) => {
    if (!canModifyProject(project)) {
      setStatusMessage({ type: 'error', text: 'Only the project owner or an administrator can delete this project.' });
      return;
    }
    setLoading(true);
    setStatusMessage(null);
    try {
      const { error } = await supabase.from('projects').delete().eq('id', project.id);
      if (error) throw error;
      setConfirmDeleteId(null);
      if (selectedProject?.id === project.id) setSelectedProject(null);
      setStatusMessage({ type: 'success', text: 'Project deleted.' });
      await fetchProjects();
    } catch (error: any) {
      console.error('Error deleting project:', error);
      setStatusMessage({ type: 'error', text: error?.message || 'Unable to delete project.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <header className="relative overflow-hidden bg-slate-900 rounded-[2.5rem] p-8 md:p-12 text-white shadow-xl">
        <img 
          src={ASSETS.EVENT_PLACEHOLDER} 
          alt="Projects Background" 
          className="absolute inset-0 w-full h-full object-cover opacity-30"
          referrerPolicy="no-referrer"
        />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight">Project Showcase</h2>
            <p className="text-slate-300 font-medium mt-2">Discover and track the progress of innovative projects.</p>
          </div>
          <button
            onClick={openCreateModal}
            className="bg-indigo-600 text-white px-8 py-4 rounded-2xl font-bold shadow-lg shadow-indigo-500/20 hover:bg-indigo-700 hover:-translate-y-0.5 transition-all flex items-center justify-center space-x-2 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            <span>Showcase Project</span>
          </button>
        </div>
      </header>

      {statusMessage && (
        <div
          className={cn(
            'p-4 rounded-2xl border text-sm font-bold flex items-center justify-between gap-3',
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          )}
        >
          <div className="flex items-center space-x-2">
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Add Project Modal */}
      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white w-full max-w-2xl rounded-[2.5rem] shadow-2xl overflow-hidden"
            >
              <div className="p-8 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight">
                  {editingProject ? 'Edit Project' : 'New Project'}
                </h3>
                <button
                  onClick={() => {
                    setIsAdding(false);
                    setEditingProject(null);
                  }}
                  className="p-2 text-slate-400 hover:text-slate-600 rounded-xl transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <form onSubmit={handleSubmit} className="p-8 space-y-6 max-h-[70vh] overflow-y-auto">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700 uppercase tracking-wider ml-1">Project Title</label>
                  <input
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all font-medium"
                    placeholder="e.g., Solar Powered Irrigation System"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700 uppercase tracking-wider ml-1">Description</label>
                  <textarea
                    required
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all font-medium min-h-[120px] resize-none"
                    placeholder="Describe your project, its goals, and current status..."
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-700 uppercase tracking-wider ml-1">Tags (comma separated)</label>
                    <input
                      type="text"
                      value={formData.tags}
                      onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all font-medium"
                      placeholder="Robotics, AI, Solar"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-700 uppercase tracking-wider ml-1">Progress (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={formData.progress}
                      onChange={(e) => setFormData({ ...formData, progress: Number(e.target.value) })}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all font-medium"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700 uppercase tracking-wider ml-1">Image URL (optional)</label>
                  <div className="relative group">
                    <ImageIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
                    <input
                      type="url"
                      value={formData.imageUrl}
                      onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 pl-12 pr-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all font-medium"
                      placeholder="https://example.com/image.jpg"
                    />
                  </div>
                </div>
                <div className="pt-4 flex justify-end space-x-4">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAdding(false);
                      setEditingProject(null);
                    }}
                    className="px-8 py-4 rounded-2xl font-bold text-slate-600 hover:bg-slate-50 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="bg-indigo-600 text-white px-12 py-4 rounded-2xl font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 hover:-translate-y-0.5 transition-all flex items-center space-x-2 disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <span>{editingProject ? 'Save Changes' : 'Showcase Project'}</span>}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Projects Grid */}
      {initialLoading ? (
        <div className="bg-slate-50 border border-slate-200 rounded-[2.5rem] p-16 text-center flex flex-col items-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
          <p className="text-sm font-bold text-slate-600">Loading student projects...</p>
        </div>
      ) : projects.length === 0 ? (
        <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-[2.5rem] p-16 text-center">
          <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center mx-auto mb-6 shadow-sm">
            <Briefcase className="w-10 h-10 text-slate-400" />
          </div>
          <h3 className="text-2xl font-bold text-slate-900 mb-2">No projects shared yet</h3>
          <p className="text-slate-500 font-medium max-w-md mx-auto mb-8">
            Be the first student, mentor, or club to showcase a build or robotics project with the community!
          </p>
          <button
            onClick={openCreateModal}
            className="bg-indigo-600 text-white px-8 py-3 rounded-2xl font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition-all inline-flex items-center space-x-2 cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            <span>Showcase Project</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {projects.map((project, index) => (
            <motion.div
              key={project.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              className="bg-white rounded-[2.5rem] border border-slate-100 overflow-hidden hover:shadow-2xl hover:shadow-indigo-50 transition-all group"
            >
              <div className="relative h-56 overflow-hidden">
                {project.image_url ? (
                  <img
                    src={project.image_url}
                    alt={project.title}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <PlaceholderImage text={project.title} />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                <div className="absolute top-4 right-4 flex space-x-2">
                  {canModifyProject(project) && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(project)}
                        title="Edit project"
                        className="p-2 bg-white/90 backdrop-blur-sm text-indigo-600 rounded-xl hover:bg-indigo-600 hover:text-white shadow-lg transition-all cursor-pointer"
                      >
                        <Edit3 className="w-5 h-5" />
                      </button>
                      {confirmDeleteId === project.id ? (
                        <div className="flex items-center space-x-1 bg-white rounded-xl p-1 shadow-lg border border-red-200">
                          <button
                            type="button"
                            onClick={() => handleDelete(project)}
                            className="px-2.5 py-1 bg-red-600 text-white text-xs font-bold rounded-lg hover:bg-red-700 cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(project.id)}
                          title="Delete project"
                          className="p-2 bg-white/90 backdrop-blur-sm text-red-600 rounded-xl hover:bg-red-600 hover:text-white shadow-lg transition-all cursor-pointer"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
              <div className="p-8">
                <div className="flex flex-wrap gap-2 mb-4">
                  {project.tags?.map((tag: string) => (
                    <span key={tag} className="px-3 py-1 bg-indigo-50 text-indigo-600 rounded-full text-xs font-bold uppercase tracking-wider">
                      {tag}
                    </span>
                  ))}
                </div>
                <h3 className="text-2xl font-bold text-slate-900 mb-3 group-hover:text-indigo-600 transition-colors">{project.title}</h3>
                <p className="text-slate-600 font-medium line-clamp-3 mb-6 leading-relaxed">
                  {project.description}
                </p>
                
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-sm font-bold">
                    <span className="text-slate-500 flex items-center">
                      <TrendingUp className="w-4 h-4 mr-2 text-emerald-500" />
                      Progress
                    </span>
                    <span className="text-slate-900">{project.progress}%</span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${project.progress}%` }}
                      transition={{ duration: 1, delay: 0.5 }}
                      className="h-full bg-emerald-500 rounded-full"
                    />
                  </div>
                </div>

                <div className="mt-8 pt-6 border-t border-slate-50 flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-600">
                      {project.owner_name?.[0] || 'U'}
                    </div>
                    <span className="text-sm font-bold text-slate-700">{project.owner_name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedProject(project)}
                    className="text-indigo-600 font-bold text-sm flex items-center space-x-1 hover:translate-x-1 transition-transform cursor-pointer"
                  >
                    <span>View Details</span>
                    <ExternalLink className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Project Details Modal */}
      <AnimatePresence>
        {selectedProject && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white w-full max-w-2xl rounded-[2.5rem] shadow-2xl overflow-hidden max-h-[85vh] flex flex-col"
            >
              <div className="p-6 md:p-8 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-2xl font-bold text-slate-900">{selectedProject.title}</h3>
                  <p className="text-xs font-bold text-slate-500 mt-1">
                    Created by {selectedProject.owner_name || 'Member'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProject(null)}
                  className="p-2 text-slate-400 hover:text-slate-700 rounded-xl cursor-pointer"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="p-6 md:p-8 space-y-5 overflow-y-auto">
                {selectedProject.image_url ? (
                  <img
                    src={selectedProject.image_url}
                    alt={selectedProject.title}
                    className="w-full h-56 object-cover rounded-2xl border border-slate-200"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <PlaceholderImage text={selectedProject.title} />
                )}
                <div className="flex flex-wrap gap-2">
                  {selectedProject.tags?.map((tag: string) => (
                    <span key={tag} className="px-3 py-1 bg-indigo-50 text-indigo-600 rounded-full text-xs font-bold uppercase tracking-wider">
                      {tag}
                    </span>
                  ))}
                </div>
                <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                  {selectedProject.description}
                </p>
                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between text-sm font-bold">
                    <span className="text-slate-500">Completion Progress</span>
                    <span className="text-slate-900">{selectedProject.progress}%</span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${selectedProject.progress}%` }}
                      className="h-full bg-emerald-500 rounded-full"
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
