import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Download,
  FileText,
  Layers,
  Loader2,
  Paperclip,
  Pause,
  Pencil,
  Play,
  Plus,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  createCampaign,
  createTemplate,
  deleteCampaign,
  deleteTemplate,
  downloadCampaignAttachment,
  getCampaigns,
  getTemplates,
  pauseCampaign,
  previewCampaignAudience,
  removeCampaignAttachment,
  resumeCampaign,
  runCampaignNow,
  scheduleCampaign,
  updateCampaign,
  updateTemplate,
  uploadCampaignAttachment,
} from '../api/campaignApi.js';

const TEMPLATE_CATEGORIES = ['intro', 'follow_up', 'wholesale', 'catalog', 'partnership', 'other'];
const CAMPAIGN_STATUSES = ['all', 'draft', 'scheduled', 'active', 'paused', 'completed'];

const STATUS_BADGE_MAP = {
  draft: 'badge-neutral',
  scheduled: 'email-status-catch-all',
  active: 'badge-success',
  paused: 'email-status-pending',
  completed: 'badge-neutral',
};

const EMPTY_STEP = (stepNumber = 1) => ({
  stepNumber,
  delayDays: stepNumber === 1 ? 0 : 3,
  subject: '',
  body: '',
  templateId: '',
});

const EMPTY_TEMPLATE_FORM = {
  name: '',
  category: 'intro',
  subject: '',
  body: '',
  isDefault: false,
};

const EMPTY_CAMPAIGN_FORM = {
  name: '',
  description: '',
  scheduledAt: '',
  targetFilter: {
    emailStatus: 'valid',
    type: 'all',
    classification: 'all',
    source: 'all',
    country: 'all',
  },
  steps: [EMPTY_STEP(1)],
};

function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toDatetimeLocalValue(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatLabel(value) {
  if (!value) return '—';
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function CampaignsPage() {
  const [activeTab, setActiveTab] = useState('campaigns');
  const [campaigns, setCampaigns] = useState([]);
  const [campaignCounts, setCampaignCounts] = useState({
    total: 0,
    draft: 0,
    scheduled: 0,
    active: 0,
    paused: 0,
    completed: 0,
  });
  const [statusFilter, setStatusFilter] = useState('all');

  const [templates, setTemplates] = useState([]);
  const [templateCategory, setTemplateCategory] = useState('all');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [busyId, setBusyId] = useState(null);

  // Campaign modal
  const [campaignModalOpen, setCampaignModalOpen] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [campaignForm, setCampaignForm] = useState(EMPTY_CAMPAIGN_FORM);
  const [campaignPdfFile, setCampaignPdfFile] = useState(null);
  const [removeExistingPdf, setRemoveExistingPdf] = useState(false);
  const [audiencePreview, setAudiencePreview] = useState(null);
  const [savingCampaign, setSavingCampaign] = useState(false);

  // Template modal
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [templateForm, setTemplateForm] = useState(EMPTY_TEMPLATE_FORM);
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Schedule modal
  const [scheduleTarget, setScheduleTarget] = useState(null);
  const [scheduleInput, setScheduleInput] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [campRes, tplRes] = await Promise.all([
        getCampaigns(statusFilter !== 'all' ? { status: statusFilter } : {}),
        getTemplates(templateCategory !== 'all' ? { category: templateCategory } : {}),
      ]);
      setCampaigns(campRes.campaigns);
      setCampaignCounts(campRes.counts);
      setTemplates(tplRes);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, templateCategory]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const scheduledAndActive = useMemo(() => {
    return [...campaigns]
      .filter((c) => c.status === 'scheduled' || c.status === 'active' || c.nextRunAt)
      .sort((a, b) => {
        const ta = a.nextRunAt || a.scheduledAt ? new Date(a.nextRunAt || a.scheduledAt).getTime() : Infinity;
        const tb = b.nextRunAt || b.scheduledAt ? new Date(b.nextRunAt || b.scheduledAt).getTime() : Infinity;
        return ta - tb;
      });
  }, [campaigns]);

  function openNewCampaign(prefillTemplate = null) {
    setEditingCampaign(null);
    setAudiencePreview(null);
    setCampaignPdfFile(null);
    setRemoveExistingPdf(false);
    setCampaignForm({
      ...EMPTY_CAMPAIGN_FORM,
      steps: [
        prefillTemplate
          ? {
              stepNumber: 1,
              delayDays: 0,
              subject: prefillTemplate.subject,
              body: prefillTemplate.body,
              templateId: prefillTemplate._id,
            }
          : EMPTY_STEP(1),
      ],
    });
    setCampaignModalOpen(true);
  }

  function openEditCampaign(campaign) {
    setEditingCampaign(campaign);
    setAudiencePreview(null);
    setCampaignPdfFile(null);
    setRemoveExistingPdf(false);
    setCampaignForm({
      name: campaign.name || '',
      description: campaign.description || '',
      scheduledAt: toDatetimeLocalValue(campaign.scheduledAt),
      targetFilter: {
        emailStatus: campaign.targetFilter?.emailStatus || 'valid',
        type: campaign.targetFilter?.type || 'all',
        classification: campaign.targetFilter?.classification || 'all',
        source: campaign.targetFilter?.source || 'all',
        country: campaign.targetFilter?.country || 'all',
      },
      steps:
        Array.isArray(campaign.steps) && campaign.steps.length > 0
          ? campaign.steps.map((s, idx) => ({
              stepNumber: idx + 1,
              delayDays: s.delayDays ?? (idx === 0 ? 0 : 3),
              subject: s.subject || '',
              body: s.body || '',
              templateId: s.templateId || '',
            }))
          : [EMPTY_STEP(1)],
    });
    setCampaignModalOpen(true);
  }

  function updateStep(index, patch) {
    setCampaignForm((prev) => ({
      ...prev,
      steps: prev.steps.map((step, i) => (i === index ? { ...step, ...patch } : step)),
    }));
  }

  function applyTemplateToStep(index, templateId) {
    const tpl = templates.find((t) => t._id === templateId);
    if (!tpl) {
      updateStep(index, { templateId: '' });
      return;
    }
    updateStep(index, {
      templateId: tpl._id,
      subject: tpl.subject,
      body: tpl.body,
    });
  }

  function addStep() {
    setCampaignForm((prev) => ({
      ...prev,
      steps: [...prev.steps, EMPTY_STEP(prev.steps.length + 1)],
    }));
  }

  function removeStep(index) {
    setCampaignForm((prev) => {
      if (prev.steps.length <= 1) return prev;
      return {
        ...prev,
        steps: prev.steps
          .filter((_, i) => i !== index)
          .map((s, i) => ({ ...s, stepNumber: i + 1 })),
      };
    });
  }

  async function handlePreviewAudience() {
    try {
      const counts = await previewCampaignAudience({ targetFilter: campaignForm.targetFilter });
      setAudiencePreview(counts);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveCampaign(e) {
    e.preventDefault();
    setSavingCampaign(true);
    setError(null);
    setFeedback(null);

    try {
      const payload = {
        name: campaignForm.name.trim(),
        description: campaignForm.description.trim(),
        targetFilter: campaignForm.targetFilter,
        scheduledAt: campaignForm.scheduledAt ? new Date(campaignForm.scheduledAt).toISOString() : null,
        steps: campaignForm.steps.map((s, idx) => ({
          stepNumber: idx + 1,
          delayDays: Number(s.delayDays) || 0,
          subject: s.subject.trim(),
          body: s.body.trim(),
          templateId: s.templateId || null,
        })),
      };

      let saved;
      if (editingCampaign) {
        saved = await updateCampaign(editingCampaign._id, payload);
        if (removeExistingPdf && !campaignPdfFile && editingCampaign.attachment) {
          await removeCampaignAttachment(saved._id);
        }
        setFeedback('Campaign updated.');
      } else {
        saved = await createCampaign(payload);
        setFeedback('Campaign created.');
      }
      if (campaignPdfFile && saved?._id) {
        await uploadCampaignAttachment(saved._id, campaignPdfFile);
      }
      setCampaignPdfFile(null);
      setRemoveExistingPdf(false);
      setCampaignModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingCampaign(false);
    }
  }

  async function handleRunNow(campaign) {
    setBusyId(campaign._id);
    setError(null);
    setFeedback(null);
    try {
      const res = await runCampaignNow(campaign._id);
      setFeedback(res.message);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleTogglePause(campaign) {
    setBusyId(campaign._id);
    setError(null);
    setFeedback(null);
    try {
      if (campaign.status === 'paused') {
        await resumeCampaign(campaign._id);
        setFeedback(`Resumed "${campaign.name}".`);
      } else {
        await pauseCampaign(campaign._id);
        setFeedback(`Paused "${campaign.name}".`);
      }
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmSchedule(e) {
    e.preventDefault();
    if (!scheduleTarget || !scheduleInput) return;
    setBusyId(scheduleTarget._id);
    setError(null);
    setFeedback(null);
    try {
      await scheduleCampaign(scheduleTarget._id, new Date(scheduleInput).toISOString());
      setFeedback(`Scheduled "${scheduleTarget.name}".`);
      setScheduleTarget(null);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteCampaign(campaign) {
    setBusyId(campaign._id);
    setError(null);
    setFeedback(null);
    try {
      await deleteCampaign(campaign._id);
      setFeedback(`Deleted "${campaign.name}".`);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  function openNewTemplate() {
    setEditingTemplate(null);
    setTemplateForm(EMPTY_TEMPLATE_FORM);
    setTemplateModalOpen(true);
  }

  function openEditTemplate(tpl) {
    setEditingTemplate(tpl);
    setTemplateForm({
      name: tpl.name || '',
      category: tpl.category || 'intro',
      subject: tpl.subject || '',
      body: tpl.body || '',
      isDefault: Boolean(tpl.isDefault),
    });
    setTemplateModalOpen(true);
  }

  async function handleSaveTemplate(e) {
    e.preventDefault();
    setSavingTemplate(true);
    setError(null);
    setFeedback(null);
    try {
      if (editingTemplate) {
        await updateTemplate(editingTemplate._id, templateForm);
        setFeedback('Template updated.');
      } else {
        await createTemplate(templateForm);
        setFeedback('Template created.');
      }
      setTemplateModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingTemplate(false);
    }
  }

  async function handleDeleteTemplate(tpl) {
    setBusyId(tpl._id);
    setError(null);
    try {
      await deleteTemplate(tpl._id);
      setFeedback(`Deleted template "${tpl.name}".`);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="stack-lg">
      <section className="stats-grid" aria-label="Campaign overview">
        <div className="stat-card">
          <div className="stat-card-header">
            <span className="stat-label">Total Campaigns</span>
            <Layers size={16} className="stat-icon" />
          </div>
          <div className="stat-value">{campaignCounts.total}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-header">
            <span className="stat-label">Active</span>
            <Play size={16} className="text-success" />
          </div>
          <div className="stat-value text-success">{campaignCounts.active}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-header">
            <span className="stat-label">Scheduled</span>
            <Calendar size={16} className="stat-icon" />
          </div>
          <div className="stat-value">{campaignCounts.scheduled}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-header">
            <span className="stat-label">Templates</span>
            <FileText size={16} className="stat-icon" />
          </div>
          <div className="stat-value">{templates.length}</div>
        </div>
      </section>

      <div className="toolbar">
        <div className="tab-bar" role="tablist" aria-label="Campaign sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'campaigns'}
            className={`tab-btn ${activeTab === 'campaigns' ? 'tab-btn-active' : ''}`}
            onClick={() => setActiveTab('campaigns')}
          >
            <Send size={15} />
            <span>Sequences</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'templates'}
            className={`tab-btn ${activeTab === 'templates' ? 'tab-btn-active' : ''}`}
            onClick={() => setActiveTab('templates')}
          >
            <FileText size={15} />
            <span>Templates</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'schedule'}
            className={`tab-btn ${activeTab === 'schedule' ? 'tab-btn-active' : ''}`}
            onClick={() => setActiveTab('schedule')}
          >
            <Clock size={15} />
            <span>Schedule</span>
          </button>
        </div>

        <div className="toolbar-actions">
          {activeTab === 'templates' ? (
            <button type="button" className="btn btn-primary" onClick={openNewTemplate}>
              <Plus size={16} />
              <span>New Template</span>
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => openNewCampaign()}>
              <Plus size={16} />
              <span>New Campaign</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="notice notice-danger notice-flush">
          <p>{error}</p>
        </div>
      )}

      {feedback && (
        <div className="notice notice-success notice-flush notice-with-action">
          <p>{feedback}</p>
          <button
            type="button"
            className="icon-btn icon-btn-neutral"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notice"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {loading ? (
        <section className="panel">
          <p className="empty-state">Loading campaigns and templates...</p>
        </section>
      ) : activeTab === 'campaigns' ? (
        <div className="stack-md">
          <div className="filter-pills">
            {CAMPAIGN_STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                className={`pill-btn ${statusFilter === st ? 'pill-btn-active' : ''}`}
                onClick={() => setStatusFilter(st)}
              >
                {formatLabel(st)}
              </button>
            ))}
          </div>

          {campaigns.length === 0 ? (
            <section className="panel empty-card">
              <span className="empty-card-icon">
                <Send size={22} />
              </span>
              <h3>No campaigns yet</h3>
              <p className="muted">Create a multi-step sequence to automate singing-bowl buyer outreach.</p>
              <button type="button" className="btn btn-primary" onClick={() => openNewCampaign()}>
                <Plus size={16} />
                <span>Create Campaign</span>
              </button>
            </section>
          ) : (
            <div className="card-grid">
              {campaigns.map((camp) => {
                const isBusy = busyId === camp._id;
                return (
                  <article key={camp._id} className="panel campaign-card">
                    <div className="panel-header-wrap">
                      <div>
                        <h3>{camp.name}</h3>
                        {camp.description && <p className="cell-secondary">{camp.description}</p>}
                      </div>
                      <span className={`badge ${STATUS_BADGE_MAP[camp.status] || 'badge-neutral'}`}>
                        {formatLabel(camp.status)}
                      </span>
                    </div>

                    <div className="step-chips">
                      {(camp.steps || []).map((step) => {
                        const triedCount = Array.isArray(step.attemptedLeadIds)
                          ? step.attemptedLeadIds.length
                          : 0;
                        return (
                          <span
                            key={step._id || step.stepNumber}
                            className={`step-chip ${
                              camp.currentStep === step.stepNumber && camp.status !== 'completed'
                                ? 'step-chip-current'
                                : ''
                            }`}
                          >
                            Step {step.stepNumber}
                            {step.delayDays > 0 ? ` (+${step.delayDays}d)` : ''}
                            {triedCount > 0 ? ` · ${triedCount} tried` : ''}
                          </span>
                        );
                      })}
                    </div>

                    {camp.attachment?.originalname && (
                      <div className="attachment-pill">
                        <Paperclip size={13} className="upload-accent-icon" />
                        <span className="cell-secondary">{camp.attachment.originalname}</span>
                        <button
                          type="button"
                          className="icon-btn icon-btn-neutral"
                          title="Download presentation PDF"
                          aria-label={`Download ${camp.attachment.originalname}`}
                          onClick={() =>
                            downloadCampaignAttachment(camp._id, camp.attachment.originalname).catch(
                              (err) => setError(err.message)
                            )
                          }
                        >
                          <Download size={13} />
                        </button>
                      </div>
                    )}

                    <div className="campaign-meta">
                      <span>
                        <Users size={13} /> {camp.stats?.totalRecipients ?? 0} audience
                      </span>
                      <span className="text-success">{camp.stats?.sent ?? 0} sent</span>
                      <span className="text-warning">{camp.stats?.skipped ?? 0} skipped</span>
                      <span className="text-danger">{camp.stats?.failed ?? 0} failed</span>
                    </div>

                    <div className="cell-secondary">
                      {camp.nextRunAt
                        ? `Next run: ${formatDateTime(camp.nextRunAt)}`
                        : camp.lastRunAt
                          ? `Last run: ${formatDateTime(camp.lastRunAt)}`
                          : camp.scheduledAt
                            ? `Scheduled: ${formatDateTime(camp.scheduledAt)}`
                            : 'Not scheduled'}
                    </div>

                    <div className="card-actions">
                      {camp.status !== 'completed' && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={isBusy}
                          onClick={() => handleRunNow(camp)}
                        >
                          {isBusy ? <Loader2 size={13} className="spin" /> : <Send size={13} />}
                          <span>Run Step {camp.currentStep || 1}</span>
                        </button>
                      )}
                      {camp.status !== 'completed' && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={isBusy}
                          onClick={() => {
                            setScheduleTarget(camp);
                            setScheduleInput(
                              toDatetimeLocalValue(
                                camp.nextRunAt || camp.scheduledAt || new Date(Date.now() + 86400000)
                              )
                            );
                          }}
                        >
                          <Calendar size={13} />
                          <span>Schedule</span>
                        </button>
                      )}
                      {(camp.status === 'active' || camp.status === 'scheduled' || camp.status === 'paused') && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={isBusy}
                          onClick={() => handleTogglePause(camp)}
                        >
                          {camp.status === 'paused' ? <Play size={13} /> : <Pause size={13} />}
                          <span>{camp.status === 'paused' ? 'Resume' : 'Pause'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn icon-btn-neutral"
                        disabled={isBusy}
                        onClick={() => openEditCampaign(camp)}
                        aria-label={`Edit ${camp.name}`}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={isBusy}
                        onClick={() => handleDeleteCampaign(camp)}
                        aria-label={`Delete ${camp.name}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : activeTab === 'templates' ? (
        <div className="stack-md">
          <div className="filter-pills">
            {['all', ...TEMPLATE_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                className={`pill-btn ${templateCategory === cat ? 'pill-btn-active' : ''}`}
                onClick={() => setTemplateCategory(cat)}
              >
                {formatLabel(cat)}
              </button>
            ))}
          </div>

          {templates.length === 0 ? (
            <section className="panel empty-card">
              <span className="empty-card-icon">
                <FileText size={22} />
              </span>
              <h3>No templates found</h3>
              <p className="muted">Save reusable email templates with {'{{name}}'} and {'{{company}}'} tokens.</p>
              <button type="button" className="btn btn-primary" onClick={openNewTemplate}>
                <Plus size={16} />
                <span>Create Template</span>
              </button>
            </section>
          ) : (
            <div className="card-grid">
              {templates.map((tpl) => (
                <article key={tpl._id} className="panel campaign-card">
                  <div className="panel-header-wrap">
                    <div>
                      <h3>{tpl.name}</h3>
                      <p className="cell-secondary">Subject: {tpl.subject}</p>
                    </div>
                    <span className="chip">{formatLabel(tpl.category)}</span>
                  </div>
                  <p className="template-snippet">{tpl.body}</p>
                  <div className="card-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setActiveTab('campaigns');
                        openNewCampaign(tpl);
                      }}
                    >
                      <Send size={13} />
                      <span>Use in Campaign</span>
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn-neutral"
                      onClick={() => openEditTemplate(tpl)}
                      aria-label={`Edit ${tpl.name}`}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => handleDeleteTemplate(tpl)}
                      aria-label={`Delete ${tpl.name}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      ) : (
        <section className="panel table-panel">
          <div className="panel-inner-header">
            <h3>Upcoming & Active Schedule</h3>
            <p className="cell-secondary">
              The backend scheduler checks for due campaigns every 60 seconds while running.
            </p>
          </div>
          {scheduledAndActive.length === 0 ? (
            <p className="empty-state">
              No scheduled or active campaigns right now. Click Schedule on any campaign to queue it.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Campaign</th>
                    <th>Status</th>
                    <th>Current Step</th>
                    <th>Next Run</th>
                    <th>Audience</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {scheduledAndActive.map((camp) => (
                    <tr key={camp._id}>
                      <td className="cell-primary">{camp.name}</td>
                      <td>
                        <span className={`badge ${STATUS_BADGE_MAP[camp.status] || 'badge-neutral'}`}>
                          {formatLabel(camp.status)}
                        </span>
                      </td>
                      <td>
                        Step {camp.currentStep || 1} of {camp.steps?.length || 0}
                      </td>
                      <td>{formatDateTime(camp.nextRunAt || camp.scheduledAt)}</td>
                      <td>{camp.stats?.totalRecipients ?? 0}</td>
                      <td className="text-right">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setScheduleTarget(camp);
                            setScheduleInput(
                              toDatetimeLocalValue(camp.nextRunAt || camp.scheduledAt || new Date())
                            );
                          }}
                        >
                          Reschedule
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Campaign Builder Modal */}
      {campaignModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="campaign-modal-title"
          onClick={() => !savingCampaign && setCampaignModalOpen(false)}
        >
          <div className="modal-card modal-card-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 id="campaign-modal-title">
                {editingCampaign ? 'Edit Campaign' : 'Create Campaign Sequence'}
              </h2>
              <button
                type="button"
                className="icon-btn icon-btn-neutral"
                onClick={() => !savingCampaign && setCampaignModalOpen(false)}
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            <form className="modal-form" onSubmit={handleSaveCampaign}>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="camp-name">Campaign Name *</label>
                  <input
                    id="camp-name"
                    required
                    value={campaignForm.name}
                    onChange={(e) => setCampaignForm({ ...campaignForm, name: e.target.value })}
                    placeholder="Spring Holistic Stores Wave"
                  />
                </div>
                <div className="field">
                  <label htmlFor="camp-schedule">Schedule Start (optional)</label>
                  <input
                    id="camp-schedule"
                    type="datetime-local"
                    value={campaignForm.scheduledAt}
                    onChange={(e) => setCampaignForm({ ...campaignForm, scheduledAt: e.target.value })}
                  />
                </div>
                <div className="field field-full">
                  <label htmlFor="camp-desc">Description</label>
                  <input
                    id="camp-desc"
                    value={campaignForm.description}
                    onChange={(e) => setCampaignForm({ ...campaignForm, description: e.target.value })}
                    placeholder="Short note about audience or offer..."
                  />
                </div>
                <div className="field field-full">
                  <label htmlFor="camp-pdf">Product Presentation PDF (attached to every send)</label>
                  <input
                    id="camp-pdf"
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      if (file && !file.name.toLowerCase().endsWith('.pdf')) {
                        setError('Only .pdf files are allowed for campaign attachments.');
                        e.target.value = '';
                        return;
                      }
                      setCampaignPdfFile(file);
                      if (file) setRemoveExistingPdf(false);
                    }}
                  />
                  {editingCampaign?.attachment?.originalname && !removeExistingPdf && !campaignPdfFile && (
                    <div className="attachment-pill" style={{ marginTop: '0.4rem' }}>
                      <Paperclip size={14} className="upload-accent-icon" />
                      <span className="cell-secondary">
                        Current PDF: <strong>{editingCampaign.attachment.originalname}</strong>
                      </span>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label="Remove current PDF"
                        onClick={() => setRemoveExistingPdf(true)}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}
                  {campaignPdfFile && (
                    <span className="cell-secondary">Selected: {campaignPdfFile.name}</span>
                  )}
                </div>
              </div>

              <div className="audience-box stack-md">
                <div className="panel-header-wrap">
                  <strong>Target Audience Filter</strong>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handlePreviewAudience}
                  >
                    <Users size={13} />
                    <span>Preview Audience</span>
                  </button>
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label>Email Status</label>
                    <select
                      value={campaignForm.targetFilter.emailStatus}
                      onChange={(e) =>
                        setCampaignForm({
                          ...campaignForm,
                          targetFilter: { ...campaignForm.targetFilter, emailStatus: e.target.value },
                        })
                      }
                    >
                      <option value="valid">Valid only</option>
                      <option value="all">All statuses</option>
                      <option value="unknown">Unknown</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Lead Type</label>
                    <select
                      value={campaignForm.targetFilter.type}
                      onChange={(e) =>
                        setCampaignForm({
                          ...campaignForm,
                          targetFilter: { ...campaignForm.targetFilter, type: e.target.value },
                        })
                      }
                    >
                      <option value="all">All types</option>
                      <option value="buyer">Buyer</option>
                      <option value="retailer">Retailer</option>
                      <option value="wholesaler">Wholesaler</option>
                      <option value="distributor">Distributor</option>
                      <option value="business">Business</option>
                      <option value="individual">Individual</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>AI Classification</label>
                    <select
                      value={campaignForm.targetFilter.classification || 'all'}
                      onChange={(e) =>
                        setCampaignForm({
                          ...campaignForm,
                          targetFilter: {
                            ...campaignForm.targetFilter,
                            classification: e.target.value,
                          },
                        })
                      }
                    >
                      <option value="all">All</option>
                      <option value="business">Business</option>
                      <option value="individual">Individual</option>
                      <option value="unknown">Unknown</option>
                      <option value="unclassified">Unclassified</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Source</label>
                    <select
                      value={campaignForm.targetFilter.source}
                      onChange={(e) =>
                        setCampaignForm({
                          ...campaignForm,
                          targetFilter: { ...campaignForm.targetFilter, source: e.target.value },
                        })
                      }
                    >
                      <option value="all">All sources</option>
                      <option value="google_places">Google Places</option>
                      <option value="csv">CSV</option>
                      <option value="manual">Manual</option>
                      <option value="linkedin">LinkedIn</option>
                      <option value="referral">Referral</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Country</label>
                    <input
                      value={
                        campaignForm.targetFilter.country === 'all'
                          ? ''
                          : campaignForm.targetFilter.country
                      }
                      onChange={(e) =>
                        setCampaignForm({
                          ...campaignForm,
                          targetFilter: {
                            ...campaignForm.targetFilter,
                            country: e.target.value.trim() || 'all',
                          },
                        })
                      }
                      placeholder="All countries"
                    />
                  </div>
                </div>
                {audiencePreview && (
                  <p className="cell-secondary">
                    Matches <strong>{audiencePreview.total}</strong> lead(s) (
                    <strong>{audiencePreview.eligible}</strong> eligible for first send).
                  </p>
                )}
              </div>

              <div className="stack-md">
                <div className="panel-header-wrap">
                  <strong>Sequence Steps ({campaignForm.steps.length})</strong>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={addStep}>
                    <Plus size={14} />
                    <span>Add Step</span>
                  </button>
                </div>

                {campaignForm.steps.map((step, index) => (
                  <div key={index} className="step-editor stack-md">
                    <div className="panel-header-wrap">
                      <strong>Step {index + 1}</strong>
                      <div className="toolbar-actions">
                        <select
                          aria-label={`Apply template to step ${index + 1}`}
                          value={step.templateId || ''}
                          onChange={(e) => applyTemplateToStep(index, e.target.value)}
                        >
                          <option value="">Apply saved template...</option>
                          {templates.map((tpl) => (
                            <option key={tpl._id} value={tpl._id}>
                              {tpl.name}
                            </option>
                          ))}
                        </select>
                        {campaignForm.steps.length > 1 && (
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => removeStep(index)}
                            aria-label={`Remove step ${index + 1}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="form-grid">
                      <div className="field field-keyword">
                        <label>Subject *</label>
                        <input
                          required
                          value={step.subject}
                          onChange={(e) => updateStep(index, { subject: e.target.value })}
                          placeholder="Singing bowls for {{company}}"
                        />
                      </div>
                      <div className="field">
                        <label>Delay (days)</label>
                        <input
                          type="number"
                          min={0}
                          max={365}
                          value={step.delayDays}
                          onChange={(e) => updateStep(index, { delayDays: Number(e.target.value) })}
                        />
                      </div>
                      <div className="field field-full">
                        <label>Body *</label>
                        <textarea
                          required
                          rows={4}
                          value={step.body}
                          onChange={(e) => updateStep(index, { body: e.target.value })}
                          placeholder="Hi {{name}}, ..."
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={savingCampaign}
                  onClick={() => setCampaignModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingCampaign}>
                  {savingCampaign
                    ? 'Saving...'
                    : editingCampaign
                      ? 'Save Campaign'
                      : 'Create Campaign'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Template Modal */}
      {templateModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="template-modal-title"
          onClick={() => !savingTemplate && setTemplateModalOpen(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 id="template-modal-title">
                {editingTemplate ? 'Edit Template' : 'Create Template'}
              </h2>
              <button
                type="button"
                className="icon-btn icon-btn-neutral"
                onClick={() => !savingTemplate && setTemplateModalOpen(false)}
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            <form className="modal-form" onSubmit={handleSaveTemplate}>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="tpl-name">Template Name *</label>
                  <input
                    id="tpl-name"
                    required
                    value={templateForm.name}
                    onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })}
                    placeholder="Follow-up #1"
                  />
                </div>
                <div className="field">
                  <label htmlFor="tpl-cat">Category</label>
                  <select
                    id="tpl-cat"
                    value={templateForm.category}
                    onChange={(e) => setTemplateForm({ ...templateForm, category: e.target.value })}
                  >
                    {TEMPLATE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {formatLabel(cat)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field field-full">
                  <label htmlFor="tpl-subject">Subject *</label>
                  <input
                    id="tpl-subject"
                    required
                    value={templateForm.subject}
                    onChange={(e) => setTemplateForm({ ...templateForm, subject: e.target.value })}
                    placeholder="Hand-hammered singing bowls for {{company}}"
                  />
                </div>
                <div className="field field-full">
                  <div className="label-row">
                    <label htmlFor="tpl-body">Body *</label>
                    <div className="var-pills">
                      <button
                        type="button"
                        className="var-pill"
                        onClick={() =>
                          setTemplateForm((prev) => ({ ...prev, body: `${prev.body}{{name}}` }))
                        }
                      >
                        + {'{{name}}'}
                      </button>
                      <button
                        type="button"
                        className="var-pill"
                        onClick={() =>
                          setTemplateForm((prev) => ({ ...prev, body: `${prev.body}{{company}}` }))
                        }
                      >
                        + {'{{company}}'}
                      </button>
                    </div>
                  </div>
                  <textarea
                    id="tpl-body"
                    required
                    rows={7}
                    value={templateForm.body}
                    onChange={(e) => setTemplateForm({ ...templateForm, body: e.target.value })}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={savingTemplate}
                  onClick={() => setTemplateModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingTemplate}>
                  {savingTemplate
                    ? 'Saving...'
                    : editingTemplate
                      ? 'Save Template'
                      : 'Create Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Schedule Modal */}
      {scheduleTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setScheduleTarget(null)}
        >
          <div className="modal-card modal-card-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Schedule Campaign</h2>
              <button
                type="button"
                className="icon-btn icon-btn-neutral"
                onClick={() => setScheduleTarget(null)}
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>
            <form className="modal-form" onSubmit={handleConfirmSchedule}>
              <p className="muted">
                Choose when <strong>{scheduleTarget.name}</strong> should execute Step{' '}
                {scheduleTarget.currentStep || 1}.
              </p>
              <div className="field">
                <label htmlFor="reschedule-dt">Date & Time *</label>
                <input
                  id="reschedule-dt"
                  type="datetime-local"
                  required
                  value={scheduleInput}
                  onChange={(e) => setScheduleInput(e.target.value)}
                />
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setScheduleTarget(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={busyId === scheduleTarget._id}>
                  Save Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
