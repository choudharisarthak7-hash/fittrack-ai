import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  FileUp,
  Info,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { wearableApi } from '../../services/wearable/wearableApi';

export const HealthConnectDiagnostic = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [importJson, setImportJson] = useState('');
  const [importing, setImporting] = useState(false);
  const [msg, setMsg] = useState(null);

  const loadDiagnostic = async () => {
    try {
      setLoading(true);
      const res = await wearableApi.getHealthConnectDiagnostic();
      setData(res);
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.detail || 'Failed to load Health Connect diagnostic.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDiagnostic();
  }, []);

  const handleImportGoogleFit = async (e) => {
    e.preventDefault();
    setMsg(null);
    let parsed;
    try {
      parsed = JSON.parse(importJson);
      if (!Array.isArray(parsed)) {
        if (Array.isArray(parsed.records)) parsed = parsed.records;
        else if (Array.isArray(parsed.DataPoints)) parsed = parsed.DataPoints;
        else throw new Error('Expected a JSON array of exported Google Fit records.');
      }
      if (parsed.length === 0) throw new Error('JSON array contains 0 records.');
    } catch (err) {
      setMsg({ type: 'error', text: `Invalid JSON: ${err.message}` });
      return;
    }

    try {
      setImporting(true);
      const res = await wearableApi.importGoogleFitRecords({
        grant_permissions: true,
        records: parsed,
      });
      setMsg({
        type: 'success',
        text: `Imported ${res.records_stored} records (${res.records_duplicates} duplicates, ${res.records_invalid} invalid).`,
      });
      setImportJson('');
      await loadDiagnostic();
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.detail || 'Google Fit import failed.' });
    } finally {
      setImporting(false);
    }
  };

  const pipeline = data?.pipeline;
  const matrix = data?.capability_matrix || [];

  return (
    <div className="space-y-6 pb-14 max-w-6xl mx-auto">
      {/* Header */}
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950/30 space-y-4">
        <button
          type="button"
          onClick={() => navigate('/wearables')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-400 hover:text-cyan-300"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Wearables Dashboard</span>
        </button>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 inline-flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5" />
              7-Day Health Connect Record Diagnostic Module
            </span>
            <h1 className="text-2xl md:text-3xl font-black text-white mt-2">
              boAt Storm Call 3 → boAt Crest → Google Fit → Health Connect
            </h1>
            <p className="text-xs md:text-sm text-slate-400 mt-1">
              Validates the latest 7 days of Health Connect record types with source origin attribution (<strong>boAt Crest</strong>, <strong>Google Fit</strong>, <strong>Phone Sensor</strong>, or other apps). Never fabricates records or mixes phone steps with watch steps.
            </p>
          </div>
          <button
            type="button"
            onClick={loadDiagnostic}
            disabled={loading}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-cyan-300 inline-flex items-center gap-2 shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Diagnostic</span>
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold ${
            msg.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Health Connect Availability & Origin Detection Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-card rounded-2xl p-4 border border-slate-800 space-y-1.5">
          <p className="text-[11px] font-bold uppercase text-slate-400">Health Connect SDK Status</p>
          <p className="text-sm font-extrabold text-cyan-300">
            {pipeline?.health_connect_sdk_status || 'awaiting_android_audit'}
          </p>
          <p className="text-[11px] text-slate-400">
            Granted permissions: {pipeline?.granted_permissions?.length || 0}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4 border border-slate-800 space-y-1.5">
          <p className="text-[11px] font-bold uppercase text-slate-400">Detected Data Origins</p>
          <div className="flex flex-wrap gap-2 pt-1">
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-200">
              Google Fit: {pipeline?.google_fit_origin_detected ? 'Detected' : 'Not Detected'}
            </span>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-200">
              boAt Crest: {pipeline?.boat_crest_origin_detected ? 'Detected' : 'Not Detected'}
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Last Android audit: {pipeline?.audited_at ? new Date(pipeline.audited_at).toLocaleString() : 'Not submitted yet'}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4 border border-slate-800 space-y-1.5">
          <p className="text-[11px] font-bold uppercase text-slate-400">Backend Sync Status</p>
          <p className="text-sm font-extrabold text-white capitalize">
            {pipeline?.last_backend_sync_status || 'No Data Available'}
          </p>
          <p className="text-[11px] text-slate-400">
            Google Fit REST APIs deprecated; Android companion pushes verified records directly.
          </p>
        </div>
      </div>

      {/* 6-Metric Health Connect Diagnostic Matrix */}
      <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-400" />
            <span>Health Connect Metric Capability &amp; Record Validation (Latest 7 Days)</span>
          </h2>
          <span className="text-xs text-slate-400">All 6 official Health Connect record types</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <th className="py-2.5 pr-3">Metric (Record Type)</th>
                <th className="py-2.5 pr-3">Availability</th>
                <th className="py-2.5 pr-3">Records Found</th>
                <th className="py-2.5 pr-3">Latest Value</th>
                <th className="py-2.5 pr-3">Timestamp</th>
                <th className="py-2.5 pr-3">Source App &amp; Origin</th>
                <th className="py-2.5 pr-3">Permission</th>
                <th className="py-2.5">Sync Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {matrix.map((row) => (
                <tr key={row.metric}>
                  <td className="py-3 pr-3">
                    <div className="font-bold text-white">{row.metric}</div>
                    <div className="text-[10px] font-mono text-slate-500">{row.record_type}</div>
                  </td>
                  <td className="py-3 pr-3">
                    {row.available ? (
                      <span className="inline-flex items-center gap-1 font-extrabold text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {row.available_label}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-extrabold text-rose-300 bg-rose-500/10 border border-rose-500/30 px-2.5 py-0.5 rounded-full">
                        <XCircle className="w-3.5 h-3.5" />
                        {row.available_label}
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-3 font-mono text-slate-200">
                    <div>{row.record_count}</div>
                    {row.phone_records_count > 0 && (
                      <div className="text-[10px] text-amber-300">
                        Phone: {row.phone_records_count} | App/Watch: {row.watch_or_app_records_count}
                      </div>
                    )}
                  </td>
                  <td className="py-3 pr-3 font-bold text-cyan-300">
                    {row.latest_value != null ? (
                      <div>
                        {Math.round(row.latest_value * 10) / 10} {row.latest_unit}
                        {row.aggregated_total != null && (
                          <div className="text-[10px] font-normal text-slate-400">
                            7d agg: {Math.round(row.aggregated_total)}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-500 font-normal">None</span>
                    )}
                  </td>
                  <td className="py-3 pr-3 text-slate-400 whitespace-nowrap">
                    {row.latest_measured_at ? new Date(row.latest_measured_at).toLocaleString() : '—'}
                  </td>
                  <td className="py-3 pr-3">
                    <div className="flex flex-wrap gap-1 mb-0.5">
                      {(row.origin_categories || []).map((cat) => (
                        <span
                          key={cat}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-cyan-200"
                        >
                          {cat}
                        </span>
                      ))}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">{row.source_display}</div>
                  </td>
                  <td className="py-3 pr-3 text-[11px] font-semibold text-slate-300">
                    {row.permission_status}
                  </td>
                  <td className="py-3 text-[11px] font-bold text-emerald-300">
                    {row.sync_status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 flex items-start gap-2 text-[11px] text-slate-400">
          <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
          <span>{data?.notes}</span>
        </div>
      </div>

      {/* Optional Google Fit Takeout / Export Migration Import */}
      <form
        onSubmit={handleImportGoogleFit}
        className="glass-card rounded-3xl p-6 border border-slate-800 space-y-3"
      >
        <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
          <FileUp className="w-4 h-4 text-cyan-400" />
          <span>Import Verified Google Fit Archive JSON (Optional Fallback)</span>
        </h3>
        <p className="text-xs text-slate-400">
          Only upload genuine exported records (e.g. Google Takeout JSON with <code>dataTypeName</code>). Existing health tracker UIs remain unmodified until your real Health Connect counts are verified.
        </p>
        <textarea
          rows={3}
          value={importJson}
          onChange={(e) => setImportJson(e.target.value)}
          placeholder='[{"dataTypeName": "com.google.step_count.delta", "value": 4200, "measured_at": "2026-12-15T06:00:00Z", "external_record_id": "gfit-1"}]'
          className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-3 text-xs font-mono text-slate-200 focus:outline-none focus:border-cyan-500"
        />
        <div className="flex items-center justify-between gap-4">
          <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
            Do not fabricate readings. Phone-generated step counts stay attributed separately.
          </span>
          <button
            type="submit"
            disabled={importing || !importJson.trim()}
            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-extrabold text-xs disabled:opacity-50 shrink-0"
          >
            {importing ? 'Importing...' : 'Validate & Import Export'}
          </button>
        </div>
      </form>
    </div>
  );
};
