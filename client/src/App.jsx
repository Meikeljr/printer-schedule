import React, { useCallback, useEffect, useRef, useState } from 'react';
// Ikon Lucide dipakai hanya untuk aksi dengan makna literal (printer, PIC,
// departemen, waktu, riwayat, edit, hapus, impor, ekspor) agar kontrol mudah dikenali.
import {
  Printer,
  Plus,
  FileSpreadsheet,
  Download,
  Search,
  RefreshCw,
  Edit2,
  Trash2,
  UploadCloud,
  History,
  X,
  User,
  Building,
  Clock3,
  ChevronDown,
  ChevronRight,
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  LogOut,
  Lock,
} from 'lucide-react';
import Login from './Login.jsx';

const inkTypeOptions = [
  { value: 'Epson 664', models: 'L110, L120, L360' },
  { value: 'Epson 003', models: 'L3110, L3210, L3250, L3251' },
  { value: 'Brother LC400 / LC77XL', models: 'Brother MFC-J6710DW' },
];

const refillPortionOptions = [
  { value: 25, label: '1/4 (25%)' },
  { value: 50, label: '1/2 (50%)' },
  { value: 75, label: '3/4 (75%)' },
  { value: 100, label: 'Penuh (100%)' },
];

function normalizeGroupValue(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function getGroupKey(item) {
  return JSON.stringify([
    normalizeGroupValue(item.nama),
    normalizeGroupValue(item.departement),
    normalizeGroupValue(item.printer),
  ]);
}

function parseLocalDate(value) {
  if (!value) return null;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function getDaysBetweenDates(earlierValue, laterValue) {
  const earlierDate = parseLocalDate(earlierValue);
  const laterDate = parseLocalDate(laterValue);
  if (!earlierDate || !laterDate) return null;
  return Math.floor((laterDate.getTime() - earlierDate.getTime()) / 86400000);
}

function getDaysSinceRefill(value, today = new Date()) {
  const lastDate = parseLocalDate(value);
  if (!lastDate) return null;
  const currentDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.floor((currentDate.getTime() - lastDate.getTime()) / 86400000);
}

function getOldestDaysSinceRefill(items) {
  const ages = items
    .map(item => getDaysSinceRefill(item.tanggal_terakhir))
    .filter(days => days !== null);
  return ages.length ? Math.max(...ages) : null;
}

function getRefillStatus(daysSince) {
  if (daysSince === null) return { className: 'status-neutral', label: 'Belum tercatat' };
  if (daysSince > 60) return { className: 'status-critical', label: 'Kritis' };
  if (daysSince >= 30) return { className: 'status-warning', label: 'Menipis' };
  return { className: 'status-safe', label: 'Aman' };
}

function formatLocalDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatHistoryDate(value) {
  const date = parseLocalDate(value);
  if (!date) return value || '-';
  return `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`;
}

function getLatestUpdateDate(items) {
  return items.reduce((latest, item) => {
    if (!item.updated_at) return latest;
    const value = typeof item.updated_at === 'string'
      ? item.updated_at.trim().replace(' ', 'T')
      : item.updated_at;
    const updatedAt = new Date(value);
    if (Number.isNaN(updatedAt.getTime())) return latest;
    return !latest || updatedAt > latest ? updatedAt : latest;
  }, null);
}

function getTodayDate() {
  return formatLocalDate(new Date());
}

function getColorClass(color) {
  return `ink-${normalizeGroupValue(color).replace('cyan', 'biru').replace('yellow', 'kuning')}`;
}

export default function App() {
  const [authStatus, setAuthStatus] = useState('checking');
  const [sessionUser, setSessionUser] = useState('');
  const [refills, setRefills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me')
      .then(async (res) => {
        if (!active) return;
        if (res.ok) {
          const data = await res.json();
          setSessionUser(data.username || '');
          setAuthStatus('authenticated');
        } else {
          setAuthStatus('guest');
        }
      })
      .catch(() => {
        if (active) setAuthStatus('guest');
      });
    return () => { active = false; };
  }, []);

  // Filters
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [colorFilter, setColorFilter] = useState('all');
  const [printerFilter, setPrinterFilter] = useState('all');
  const [sortOption, setSortOption] = useState('nama-asc');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedGroups, setExpandedGroups] = useState({});

  // Modals
  const [showFormModal, setShowFormModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showPicEditModal, setShowPicEditModal] = useState(false);
  const [picEditGroup, setPicEditGroup] = useState(null);
  const [picEditName, setPicEditName] = useState('');
  const [savingPicName, setSavingPicName] = useState(false);
  const [picEditMode, setPicEditMode] = useState(false);
  const [picDraftNames, setPicDraftNames] = useState({});
  const [picDraftDepartments, setPicDraftDepartments] = useState({});
  const [picDraftPrinters, setPicDraftPrinters] = useState({});
  const [editingItem, setEditingItem] = useState(null);
  const [historyData, setHistoryData] = useState([]);
  const [refillItem, setRefillItem] = useState(null);
  const [refillDate, setRefillDate] = useState(getTodayDate());
  const [refillPortion, setRefillPortion] = useState(100);
  const [savingRefill, setSavingRefill] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    nama: '',
    departement: '',
    printer: '',
    warna: 'Hitam',
    tanggal_terakhir: getTodayDate(),
    catatan: '',
  });

  // Excel File State
  const [uploadFile, setUploadFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  // Fetch Data
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/refills');
      if (response.status === 401) {
        setAuthStatus('guest');
        setLoading(false);
        return;
      }
      let resData;
      try {
        resData = await response.json();
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        throw new Error(
          `Server mengirim respons kosong atau JSON tidak valid (HTTP ${response.status}). Pastikan backend API berjalan.`
        );
      }

      if (response.ok && resData.success) {
        setRefills(resData.data);
        setLoadError('');
      } else {
        throw new Error(resData.message || 'Gagal mengambil data printer.');
      }
    } catch (err) {
      console.error('Gagal mengambil data:', err);
      setLoadError(err.message || 'Gagal mengambil data dari server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authStatus === 'authenticated') fetchData();
  }, [authStatus, fetchData]);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setRefills([]);
      setSessionUser('');
      setAuthStatus('guest');
    }
  };

  useEffect(() => {
    if (!showFormModal && !showImportModal && !showHistoryModal && !showPicEditModal && !refillItem) return undefined;

    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      setShowFormModal(false);
      setShowImportModal(false);
      setShowHistoryModal(false);
      setShowPicEditModal(false);
      setRefillItem(null);
    };

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [showFormModal, showImportModal, showHistoryModal, showPicEditModal, refillItem]);

  // Handle Create / Update Data
  const handleSubmitForm = async (e) => {
    e.preventDefault();
    try {
      const url = editingItem ? `/api/refills/${editingItem.id}` : '/api/refills';
      const method = editingItem ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await res.json();
      if (data.success) {
        alert(data.message);
        setShowFormModal(false);
        resetForm();
        fetchData();
      } else {
        alert('Gagal: ' + data.message);
      }
    } catch (err) {
      alert('Terjadi kesalahan: ' + err.message);
    }
  };

  // Quick Refill Date Update to Today
  const handleQuickRefill = (item) => {
    setRefillItem(item);
    setRefillDate(getTodayDate());
    setRefillPortion(100);
  };

  const saveRefillDate = async (event) => {
    event.preventDefault();
    if (!refillItem || !refillDate) return;
    setSavingRefill(true);
    try {
      const response = await fetch(`/api/refills/${refillItem.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...refillItem,
          tanggal_terakhir: refillDate,
          porsi_isi: refillPortion,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || 'Gagal menyimpan tanggal isi ulang.');
      setRefillItem(null);
      await fetchData();
      alert('Tanggal isi ulang berhasil diperbarui.');
    } catch (err) {
      alert('Gagal meng-update: ' + err.message);
    } finally {
      setSavingRefill(false);
    }
  };

  // Delete Data
  const handleDelete = async (id) => {
    if (window.confirm('Apakah Anda yakin ingin menghapus data isi ulang printer ini?')) {
      try {
        const res = await fetch(`/api/refills/${id}`, { method: 'DELETE' });
        const data = await res.json();
        if (data.success) {
          fetchData();
        }
      } catch (err) {
        alert('Gagal menghapus: ' + err.message);
      }
    }
  };

  // Fetch History
  const handleShowHistory = async (item) => {
    try {
      const res = await fetch(`/api/history/${item.id}`).then(r => r.json());
      if (res.success) {
        setHistoryData(res.data);
        setEditingItem(item);
        setShowHistoryModal(true);
      }
    } catch (err) {
      alert('Gagal memuat riwayat: ' + err.message);
    }
  };

  // Handle Excel Upload
  const handleUploadExcel = async (e) => {
    e.preventDefault();
    if (!uploadFile) {
      alert('Pilih file Excel terlebih dahulu!');
      return;
    }

    setUploading(true);
    const formDataUpload = new FormData();
    formDataUpload.append('file', uploadFile);

    try {
      const res = await fetch('/api/refills/import-excel', {
        method: 'POST',
        body: formDataUpload,
      });

      const data = await res.json();
      if (data.success) {
        alert(data.message);
        setShowImportModal(false);
        setUploadFile(null);
        fetchData();
      } else {
        alert('Gagal mengimpor: ' + data.message);
      }
    } catch (err) {
      alert('Terjadi kesalahan unggah: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormData({
      nama: item.nama,
      departement: item.departement,
      printer: item.printer,
      warna: item.warna,
      tanggal_terakhir: item.tanggal_terakhir,
      catatan: item.catatan || '',
    });
    setShowFormModal(true);
  };

  const openPicEditModal = (group) => {
    setPicEditGroup(group);
    setPicEditName(group.nama);
    setShowPicEditModal(true);
  };

  const openHeaderPicEditModal = () => {
    if (groups.length === 0) {
      alert('Belum ada data PIC yang dapat diedit.');
      return;
    }
    setPicDraftNames(Object.fromEntries(groups.map(group => [group.key, group.nama])));
    setPicDraftDepartments(Object.fromEntries(groups.map(group => [group.key, group.departement])));
    setPicDraftPrinters(Object.fromEntries(groups.map(group => [group.key, group.printer])));
    setPicEditMode(true);
  };

  const cancelPicEditMode = () => {
    setPicEditMode(false);
    setPicDraftNames({});
    setPicDraftDepartments({});
    setPicDraftPrinters({});
  };

  const savePicEditMode = async () => {
    setSavingPicName(true);
    try {
      let updatedCount = 0;
      for (const group of groups) {
        const draftName = String(picDraftNames[group.key] || '').trim();
        const draftDepartment = String(picDraftDepartments[group.key] || '').trim();
        const draftPrinter = String(picDraftPrinters[group.key] || '').trim();
        if (!draftName) {
          throw new Error(`Nama PIC tidak boleh kosong untuk ${group.departement || 'departemen'}.`);
        }
        if (!draftDepartment) {
          throw new Error(`Departemen tidak boleh kosong untuk ${draftName}.`);
        }
        if (!draftPrinter) {
          throw new Error(`Jenis tinta tidak boleh kosong untuk ${draftName}.`);
        }
        if (
          draftName === group.nama &&
          draftDepartment === group.departement &&
          draftPrinter === group.printer
        ) continue;

        const response = await fetch('/api/pic/update-name', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            oldNama: group.nama,
            departement: group.departement,
            printer: group.printer,
            nama: draftName,
            newDepartement: draftDepartment,
            newPrinter: draftPrinter,
          }),
        });
        const data = await response.json();
        if (!response.ok || !data.success) {
          throw new Error(data.message || `Gagal mengubah nama PIC ${group.nama}.`);
        }
        updatedCount++;
      }
      await fetchData();
      setPicEditMode(false);
      setPicDraftNames({});
      alert(updatedCount ? `${updatedCount} nama PIC berhasil diperbarui.` : 'Tidak ada perubahan nama PIC.');
    } catch (err) {
      alert('Gagal menyimpan perubahan PIC: ' + err.message);
    } finally {
      setSavingPicName(false);
    }
  };

  const savePicName = async (event) => {
    event.preventDefault();
    const newName = picEditName.trim();
    if (!picEditGroup || !newName) return;

    setSavingPicName(true);
    try {
      const response = await fetch('/api/pic/update-name', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          oldNama: picEditGroup.nama,
          departement: picEditGroup.departement,
          printer: picEditGroup.printer,
          nama: newName,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Gagal mengubah nama PIC.');
      }
      setShowPicEditModal(false);
      setPicEditGroup(null);
      await fetchData();
      alert(data.message);
    } catch (err) {
      alert('Gagal mengubah nama PIC: ' + err.message);
    } finally {
      setSavingPicName(false);
    }
  };

  const deletePicGroup = async (group) => {
    if (!window.confirm(`Hapus PIC "${group.nama}" beserta seluruh warna tinta untuk ${group.printer}?`)) return;

    try {
      const response = await fetch('/api/pic/group', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama: group.nama,
          departement: group.departement,
          printer: group.printer,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Gagal menghapus kelompok PIC.');
      }
      await fetchData();
      alert(data.message);
    } catch (err) {
      alert('Gagal menghapus kelompok PIC: ' + err.message);
    }
  };

  const resetForm = () => {
    setEditingItem(null);
    setFormData({
      nama: '',
      departement: '',
      printer: '',
      warna: 'Hitam',
      tanggal_terakhir: getTodayDate(),
      catatan: '',
    });
  };

  const groups = Object.values(refills.reduce((grouped, item) => {
    const key = getGroupKey(item);
    if (!grouped[key]) {
      grouped[key] = {
        key,
        nama: item.nama,
        departement: item.departement,
        printer: item.printer,
        items: [],
      };
    }
    grouped[key].items.push(item);
    return grouped;
  }, {}));

  const overdueRefillCount = refills.filter((item) => {
    const daysSince = getDaysSinceRefill(item.tanggal_terakhir);
    return daysSince !== null && daysSince > 60;
  }).length;
  const latestUpdateDate = getLatestUpdateDate(refills);

  const departments = Array.from(new Set(refills.map(item => item.departement))).filter(Boolean).sort();
  const printerTypes = Array.from(new Set(refills.map(item => item.printer))).filter(Boolean).sort();
  const filteredGroups = groups.flatMap((group) => {
    const query = normalizeGroupValue(search);
    const matchesSearch = !query || [
      group.nama,
      group.departement,
      group.printer,
    ].some(value => normalizeGroupValue(value).includes(query));
    const matchesDepartment = deptFilter === 'all' || normalizeGroupValue(group.departement) === normalizeGroupValue(deptFilter);
    const matchesPrinter = printerFilter === 'all' || normalizeGroupValue(group.printer) === normalizeGroupValue(printerFilter);
    const matchingItems = group.items.filter(item => (
      colorFilter === 'all' || normalizeGroupValue(item.warna) === normalizeGroupValue(colorFilter)
    ));
    const visibleItems = overdueOnly
      ? matchingItems.filter(item => getDaysSinceRefill(item.tanggal_terakhir) > 60)
      : matchingItems;
    if (!matchesSearch || !matchesDepartment || !matchesPrinter || visibleItems.length === 0) return [];
    return [{ ...group, visibleItems }];
  }).sort((groupA, groupB) => {
    let comparison = 0;
    if (sortOption.startsWith('nama-')) {
      comparison = String(groupA.nama || '').localeCompare(String(groupB.nama || ''), 'id', { sensitivity: 'base' });
      if (!comparison) comparison = String(groupA.departement || '').localeCompare(String(groupB.departement || ''), 'id', { sensitivity: 'base' });
      if (!comparison) comparison = String(groupA.printer || '').localeCompare(String(groupB.printer || ''), 'id', { sensitivity: 'base' });
    } else {
      const ageA = getOldestDaysSinceRefill(groupA.visibleItems);
      const ageB = getOldestDaysSinceRefill(groupB.visibleItems);
      if (ageA === null || ageB === null) {
        if (ageA === ageB) return String(groupA.nama || '').localeCompare(String(groupB.nama || ''), 'id', { sensitivity: 'base' });
        return ageA === null ? 1 : -1;
      }
      comparison = ageA - ageB;
    }
    const direction = sortOption.endsWith('desc') ? -1 : 1;
    return comparison * direction;
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [search, deptFilter, colorFilter, printerFilter, sortOption, overdueOnly]);

  const pageCount = Math.max(1, Math.ceil(filteredGroups.length / pageSize));
  const displayedPage = Math.min(currentPage, pageCount);
  const pageGroups = filteredGroups.slice((displayedPage - 1) * pageSize, displayedPage * pageSize);
  const orderedHistory = [...historyData].sort((itemA, itemB) => (
    (parseLocalDate(itemB.tanggal_refill)?.getTime() ?? 0) -
    (parseLocalDate(itemA.tanggal_refill)?.getTime() ?? 0)
  ));
  const refillIntervals = orderedHistory.slice(0, -1)
    .map((item, index) => getDaysBetweenDates(
      orderedHistory[index + 1].tanggal_refill,
      item.tanggal_refill
    ))
    .filter(days => days !== null && days > 0);
  const averageRefillInterval = refillIntervals.length
    ? refillIntervals.reduce((total, days) => total + days, 0) / refillIntervals.length
    : null;

  const toggleGroup = (key) => {
    setExpandedGroups(current => ({ ...current, [key]: !current[key] }));
  };

  const sortHeaderIcon = (field) => {
    if (!sortOption.startsWith(`${field}-`)) return <ArrowDownUp size={14} />;
    return sortOption.endsWith('asc') ? <ArrowUp size={14} /> : <ArrowDown size={14} />;
  };

  const setHeaderSort = (field) => {
    setSortOption((current) => {
      if (field === 'nama') {
        return current.startsWith('nama-')
          ? (current === 'nama-asc' ? 'nama-desc' : 'nama-asc')
          : 'nama-asc';
      }
      return current.startsWith('days-')
        ? (current === 'days-desc' ? 'days-asc' : 'days-desc')
        : 'days-desc';
    });
  };

  if (authStatus === 'checking') {
    return (
      <main className="login-page">
        <div className="login-loading"><Lock size={20} /> Memeriksa sesi...</div>
      </main>
    );
  }

  if (authStatus !== 'authenticated') {
    return (
      <Login
        onSuccess={(username) => {
          setSessionUser(username);
          setAuthStatus('authenticated');
        }}
      />
    );
  }

  return (
    <div className="app-container">
      {/* Header Section */}
      <header className="app-header">
        <div className="brand-title">
          <div className="brand-icon">
            <Printer size={28} />
          </div>
          <div>
            <h1>Sistem Isi Ulang Tinta Printer</h1>
            <p>Kelola jenis tinta dan hitungan hari sejak isi ulang terakhir</p>
          </div>
        </div>

        <div className="header-actions">
          <button
            className="btn btn-secondary"
            onClick={() => setShowImportModal(true)}
          >
            <FileSpreadsheet size={18} /> Impor Excel
          </button>
          <a
            href="/api/refills/export-excel"
            className="btn btn-secondary"
            target="_blank"
            rel="noreferrer"
          >
            <Download size={18} /> Ekspor Excel
          </a>
          <button
            className="btn btn-secondary"
            onClick={picEditMode ? cancelPicEditMode : openHeaderPicEditModal}
            disabled={savingPicName}
          >
            {picEditMode ? <X size={18} /> : <Edit2 size={18} />}
            {picEditMode ? 'Batal Edit' : 'Edit'}
          </button>
          {picEditMode && (
            <button
              className="btn btn-primary"
              onClick={savePicEditMode}
              disabled={savingPicName}
            >
              {savingPicName ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          )}
          <button
            className="btn btn-primary"
            onClick={() => {
              resetForm();
              setShowFormModal(true);
            }}
          >
            <Plus size={18} /> Tambah Data
          </button>
          <button
            className="btn btn-secondary"
            onClick={handleLogout}
            title={sessionUser ? `Masuk sebagai ${sessionUser}` : 'Keluar'}
          >
            <LogOut size={18} /> Keluar
          </button>
        </div>
      </header>

      <section className="stats-grid" aria-label="Ringkasan data printer">
        <article className="stat-card">
          <span className="stat-icon stat-icon-blue"><Printer size={20} /></span>
          <div><p>Total Kelompok Tinta</p><strong>{groups.length}</strong><small>Unik per PIC, departemen, dan jenis tinta</small></div>
        </article>
        <button
          type="button"
          className={`stat-card stat-card-action${overdueOnly ? ' is-active' : ''}`}
          onClick={() => setOverdueOnly(current => !current)}
          aria-pressed={overdueOnly}
          title={overdueOnly ? 'Tampilkan semua data' : 'Filter hanya tinta lebih dari 60 hari'}
        >
          <span className="stat-icon stat-icon-amber"><Clock3 size={20} /></span>
          <div>
            <p>Tinta lebih dari 60 hari</p>
            <strong>{loading ? 'Memuat' : loadError ? 'Gagal' : overdueRefillCount}</strong>
            <small>{overdueOnly ? 'Filter aktif · klik untuk menampilkan semua' : 'Klik untuk memfilter tinta kritis'}</small>
          </div>
        </button>
        <aside className="stats-info-card" aria-label="Informasi pengingat isi ulang">
          <div className="stats-info-heading">
            <span className="stat-icon stat-icon-blue"><Clock3 size={20} /></span>
            <p>Informasi pengingat</p>
          </div>
          <dl className="stats-info-list">
            <div>
              <dt>Batas pengingat isi ulang</dt>
              <dd>60 hari</dd>
            </div>
            <div>
              <dt>Terakhir diperbarui</dt>
              <dd>{latestUpdateDate ? latestUpdateDate.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : 'Belum tersedia'}</dd>
            </div>
          </dl>
          <p className="stats-info-note">Tanggal kosong berarti riwayat isi ulang belum tercatat.</p>
        </aside>
      </section>

      {loadError && <div className="load-error" role="alert">Data gagal dimuat: {loadError}</div>}

      {/* Main Table Card */}
      <div className="main-card">
        {/* Search & Filters */}
        <div className="card-header-tools">
          <div className="search-box">
            <Search className="search-icon" size={18} />
            <input
              type="text"
              placeholder="Cari nama PIC, departemen, atau jenis tinta..."
              aria-label="Cari nama PIC, departemen, atau jenis tinta"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="filter-group">
            {/* Dept Filter */}
            <select
              className="select-input"
              aria-label="Filter departemen"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
            >
              <option value="all">Semua Departemen</option>
              {departments.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>

            <select
              className="select-input"
              value={printerFilter}
              onChange={(e) => setPrinterFilter(e.target.value)}
              aria-label="Filter jenis tinta"
            >
              <option value="all">Semua Jenis Tinta</option>
              {printerTypes.map((printer) => <option key={printer} value={printer}>{printer}</option>)}
            </select>
            <select
              className="select-input"
              aria-label="Filter warna tinta"
              value={colorFilter}
              onChange={(e) => setColorFilter(e.target.value)}
            >
              <option value="all">Semua Warna Tinta</option>
              <option value="Hitam">Hitam</option>
              <option value="Magenta">Magenta</option>
              <option value="Biru">Biru (Cyan)</option>
              <option value="Kuning">Kuning (Yellow)</option>
            </select>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setSearch('');
                setDeptFilter('all');
                setColorFilter('all');
                setPrinterFilter('all');
                setOverdueOnly(false);
              }}
              title="Reset Filter"
            >
              <RefreshCw size={15} /> Reset
            </button>
          </div>
        </div>

        {/* Table Content */}
        <div className="table-responsive">
          {loading ? (
            <div className="empty-state">Memuat data...</div>
          ) : filteredGroups.length === 0 ? (
            <div className="empty-state">
              <Printer className="empty-icon" />
              <p>Tidak ada kelompok tinta yang cocok dengan pencarian atau filter.</p>
            </div>
          ) : (
            <table className="custom-table">
              <thead>
                <tr>
                  <th>No</th>
                  <th aria-sort={sortOption.startsWith('nama-') ? (sortOption.endsWith('asc') ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" className="sort-header" onClick={() => setHeaderSort('nama')}>
                      Nama PIC {sortHeaderIcon('nama')}
                    </button>
                  </th>
                  <th>Departemen</th>
                  <th>Jenis Tinta</th>
                  <th>Warna Tinta</th>
                  <th aria-sort={sortOption.startsWith('days-') ? (sortOption.endsWith('asc') ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" className="sort-header" onClick={() => setHeaderSort('days')}>
                      Hari Sejak Isi Ulang {sortHeaderIcon('days')}
                    </button>
                  </th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {pageGroups.map((group, idx) => {
                  const expanded = Boolean(expandedGroups[group.key]);
                  return (
                    <React.Fragment key={group.key}>
                    <tr className="group-row">
                      <td style={{ fontWeight: 700, color: '#334155' }}>{(displayedPage - 1) * pageSize + idx + 1}</td>
                      <td>
                        {picEditMode ? (
                          <input
                            type="text"
                            className="pic-inline-input"
                            value={picDraftNames[group.key] ?? group.nama}
                            onChange={(event) => setPicDraftNames(current => ({
                              ...current,
                              [group.key]: event.target.value,
                            }))}
                            aria-label={`Nama PIC untuk ${group.departement}`}
                          />
                        ) : (
                          <div className="pic-cell">
                            <User size={16} />
                            <strong>{group.nama}</strong>
                          </div>
                        )}
                      </td>
                      <td>
                        {picEditMode ? (
                          <select
                            className="pic-inline-select"
                            value={picDraftDepartments[group.key] ?? group.departement}
                            onChange={(event) => setPicDraftDepartments(current => ({
                              ...current,
                              [group.key]: event.target.value,
                            }))}
                            aria-label={`Departemen untuk ${group.nama}`}
                          >
                            {picDraftDepartments[group.key] &&
                              !departments.some(department => department === (picDraftDepartments[group.key] ?? group.departement)) && (
                                <option value={picDraftDepartments[group.key]}>
                                  {picDraftDepartments[group.key]} (data lama)
                                </option>
                              )}
                            {departments.map(department => (
                              <option key={department} value={department}>{department}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="department-cell">
                            <Building size={15} /> {group.departement}
                          </span>
                        )}
                      </td>
                      <td>
                        {picEditMode ? (
                          <select
                            className="pic-inline-select"
                            value={picDraftPrinters[group.key] ?? group.printer}
                            onChange={(event) => setPicDraftPrinters(current => ({
                              ...current,
                              [group.key]: event.target.value,
                            }))}
                            aria-label={`Jenis tinta untuk ${group.nama}`}
                          >
                            {picDraftPrinters[group.key] &&
                              !inkTypeOptions.some(option => option.value === (picDraftPrinters[group.key] ?? group.printer)) && (
                                <option value={picDraftPrinters[group.key]}>{picDraftPrinters[group.key]} (data lama)</option>
                              )}
                            {inkTypeOptions.map(option => (
                              <option key={option.value} value={option.value}>{option.value}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="printer-type">{group.printer}</span>
                        )}
                      </td>
                      <td>
                        <div className="color-chip-list">
                          {group.visibleItems.map((item) => (
                            <button
                              type="button"
                              key={item.id}
                              className={`ink-badge color-chip ${getColorClass(item.warna)}`}
                              onClick={() => handleQuickRefill(item)}
                              title={`Catat isi ulang ${item.warna} (terakhir: ${item.tanggal_terakhir || 'belum tercatat'})`}
                            >
                              <span className="ink-dot"></span>
                              {item.warna}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td>
                        <div className="refill-age-summary">
                          {group.visibleItems.map((item) => {
                            const daysSince = getDaysSinceRefill(item.tanggal_terakhir);
                            const status = getRefillStatus(daysSince);
                            return (
                              <span
                                key={item.id}
                                className={`refill-age-badge ${status.className} ${getColorClass(item.warna)}`}
                                aria-label={`${item.warna}: ${daysSince === null ? 'belum tercatat' : `${daysSince} hari`}, ${status.label}`}
                                title={`${item.warna} · ${status.label}`}
                              >
                                <span className="ink-dot" aria-hidden="true"></span>
                                <span>{daysSince === null ? 'Belum tercatat' : `${daysSince} hari`}</span>
                                <small>{status.label}</small>
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td>
                        <div className="action-group">
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => toggleGroup(group.key)}
                            aria-expanded={expanded}
                            title={expanded ? 'Tutup detail kelompok' : 'Lihat detail kelompok'}
                          >
                            {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                            Detail
                          </button>
                          {picEditMode && (
                            <button
                              className="btn btn-danger btn-sm"
                              onClick={() => deletePicGroup(group)}
                              title={`Hapus PIC ${group.nama} beserta seluruh warna tinta`}
                            >
                              <Trash2 size={15} />
                              Hapus
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="detail-row" key={`${group.key}-detail`}>
                        <td colSpan="7">
                          <div className="detail-panel">
                            <div className="detail-heading">
                              <div><strong>{group.nama}</strong><span>{group.departement} · {group.printer}</span></div>
                            </div>
                            <div className="color-detail-grid">
                              {group.visibleItems.map((item) => {
                                const daysSince = getDaysSinceRefill(item.tanggal_terakhir);
                                const status = getRefillStatus(daysSince);
                                return (
                                  <article className="color-detail-card" key={item.id}>
                                    <div className="color-detail-title">
                                      <span className={`ink-badge ${getColorClass(item.warna)}`}><span className="ink-dot"></span>{item.warna}</span>
                                    </div>
                                    <div className="color-detail-data">
                                      <span><Clock3 size={14} /> {daysSince === null ? 'Belum ada catatan isi ulang' : `${daysSince} hari sejak isi ulang terakhir`}</span>
                                      <span className={`refill-status-label ${status.className}`}>{status.label}</span>
                                    </div>
                                    <div className="action-group detail-actions">
                                      <button className="btn btn-success btn-sm" onClick={() => handleQuickRefill(item)}><RefreshCw size={13} /> Isi Ulang</button>
                                      <button className="btn btn-secondary btn-sm" onClick={() => handleShowHistory(item)} title="Riwayat isi ulang" aria-label={`Riwayat isi ulang ${item.warna}`}><History size={14} aria-hidden="true" /></button>
                                      <button className="btn btn-secondary btn-sm" onClick={() => openEditModal(item)} title="Edit data warna" aria-label={`Edit data ${item.warna}`}><Edit2 size={14} aria-hidden="true" /></button>
                                      <button className="btn btn-danger btn-sm" onClick={() => handleDelete(item.id)} title="Hapus data warna" aria-label={`Hapus data ${item.warna}`}><Trash2 size={14} aria-hidden="true" /></button>
                                    </div>
                                  </article>
                                );
                              })}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        {!loading && filteredGroups.length > 0 && (
          <div className="table-pagination">
            <span className="pagination-summary">
              Menampilkan {(displayedPage - 1) * pageSize + 1}-{Math.min(displayedPage * pageSize, filteredGroups.length)} dari {filteredGroups.length} kelompok
            </span>
            <div className="pagination-controls">
              <label className="page-size-control">
                <span>Baris per halaman</span>
                <select
                  className="select-input"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  aria-label="Jumlah data per halaman"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </label>
              <div className="pagination-buttons">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setCurrentPage(page => Math.max(1, page - 1))}
                  disabled={displayedPage === 1}
                >
                  Sebelumnya
                </button>
                <span aria-live="polite">Halaman {displayedPage} dari {pageCount}</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setCurrentPage(page => Math.min(pageCount, page + 1))}
                  disabled={displayedPage === pageCount}
                >
                  Berikutnya
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {refillItem && (
        <div className="modal-overlay">
          <div className="modal-content refill-modal" role="dialog" aria-modal="true" aria-labelledby="refill-modal-title">
            <div className="modal-header">
              <h2 id="refill-modal-title">Catat Isi Ulang</h2>
              <button className="close-btn" onClick={() => setRefillItem(null)} aria-label="Tutup">
                <X size={20} />
              </button>
            </div>
            <div className="refill-context">
              <strong>{refillItem.nama}</strong>
              <span>{refillItem.departement}</span>
              <span>{refillItem.printer} · {refillItem.warna}</span>
            </div>
            <form onSubmit={saveRefillDate}>
              <div className="form-group">
                <label htmlFor="refill-portion">Porsi tinta yang ditambahkan</label>
                <select
                  id="refill-portion"
                  className="form-input"
                  required
                  value={refillPortion}
                  onChange={(event) => setRefillPortion(Number(event.target.value))}
                >
                  {refillPortionOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="refill-date">Tanggal isi ulang</label>
                <input
                  id="refill-date"
                  type="date"
                  className="form-input"
                  required
                  value={refillDate}
                  onChange={(event) => setRefillDate(event.target.value)}
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setRefillItem(null)}>Batal</button>
                <button type="submit" className="btn btn-primary" disabled={savingRefill}>
                  {savingRefill ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showPicEditModal && (
        <div className="modal-overlay">
          <div className="modal-content pic-edit-modal" role="dialog" aria-modal="true" aria-labelledby="pic-edit-modal-title">
            <div className="modal-header">
              <h2 id="pic-edit-modal-title">Edit Nama PIC</h2>
              <button className="close-btn" onClick={() => setShowPicEditModal(false)} aria-label="Tutup">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={savePicName}>
              {!picEditGroup ? (
                <div className="form-group">
                  <label htmlFor="pic-edit-group">Pilih PIC</label>
                  <select
                    id="pic-edit-group"
                    className="form-input"
                    required
                    value=""
                    onChange={(event) => {
                      const group = groups.find(item => item.key === event.target.value);
                      if (!group) return;
                      setPicEditGroup(group);
                      setPicEditName(group.nama);
                    }}
                  >
                    <option value="" disabled>Pilih nama PIC dan kelompok tinta</option>
                    {groups.map((group) => (
                      <option key={group.key} value={group.key}>
                        {group.nama} · {group.departement} · {group.printer}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="refill-context">
                  <strong>{picEditGroup.nama}</strong>
                  <span>{picEditGroup.departement}</span>
                  <span>{picEditGroup.printer}</span>
                </div>
              )}
              <div className="form-group">
                <label htmlFor="pic-edit-name">Nama PIC baru</label>
                <input
                  id="pic-edit-name"
                  type="text"
                  className="form-input"
                  required
                  value={picEditName}
                  onChange={(event) => setPicEditName(event.target.value)}
                  placeholder="Masukkan nama PIC"
                  autoFocus
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowPicEditModal(false)}>
                  Batal
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingPicName}>
                  {savingPicName ? 'Menyimpan...' : 'Simpan Nama PIC'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 1: Input / Edit Data */}
      {showFormModal && (
        <div className="modal-overlay">
          <div className="modal-content" role="dialog" aria-modal="true" aria-labelledby="printer-form-title">
            <div className="modal-header">
              <h2 id="printer-form-title">{editingItem ? 'Edit Data Printer' : 'Tambah Data Printer Baru'}</h2>
              <button className="close-btn" onClick={() => setShowFormModal(false)} aria-label="Tutup dialog data printer">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitForm}>
              <div className="form-group">
                <label htmlFor="printer-nama">Nama PIC (Petugas / Pengguna)</label>
                <input
                  id="printer-nama"
                  type="text"
                  className="form-input"
                  required
                  placeholder="Contoh: Budi Santoso"
                  value={formData.nama}
                  onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="printer-departement">Departemen</label>
                  <input
                    id="printer-departement"
                    type="text"
                    className="form-input"
                    required
                    placeholder="Contoh: Keuangan"
                    value={formData.departement}
                    onChange={(e) => setFormData({ ...formData, departement: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="printer-warna">Warna Tinta</label>
                  <select
                    id="printer-warna"
                    className="form-input"
                    value={formData.warna}
                    onChange={(e) => setFormData({ ...formData, warna: e.target.value })}
                  >
                    <option value="Hitam">Hitam</option>
                    <option value="Magenta">Magenta</option>
                    <option value="Biru">Biru (Cyan)</option>
                    <option value="Kuning">Kuning (Yellow)</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="printer-jenis">Jenis Tinta Printer</label>
                <select
                  id="printer-jenis"
                  className="form-input"
                  required
                  value={formData.printer}
                  onChange={(e) => setFormData({ ...formData, printer: e.target.value })}
                >
                  <option value="" disabled>Pilih jenis tinta printer</option>
                  {formData.printer && !inkTypeOptions.some((option) => option.value === formData.printer) && (
                    <option value={formData.printer}>{formData.printer} (data lama)</option>
                  )}
                  {inkTypeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.value}: {option.models}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="printer-tanggal">Tanggal Isi Ulang Terakhir</label>
                <input
                  id="printer-tanggal"
                  type="date"
                  className="form-input"
                  required
                  value={formData.tanggal_terakhir}
                  onChange={(e) => setFormData({ ...formData, tanggal_terakhir: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label htmlFor="printer-catatan">Catatan (Opsional)</label>
                <input
                  id="printer-catatan"
                  type="text"
                  className="form-input"
                  placeholder="Catatan pengisian..."
                  value={formData.catatan}
                  onChange={(e) => setFormData({ ...formData, catatan: e.target.value })}
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowFormModal(false)}
                >
                  Batal
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingItem ? 'Simpan Perubahan' : 'Tambah Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Import Excel */}
      {showImportModal && (
        <div className="modal-overlay">
          <div className="modal-content" role="dialog" aria-modal="true" aria-labelledby="import-modal-title">
            <div className="modal-header">
              <h2 id="import-modal-title">Impor Data dari Excel</h2>
              <button className="close-btn" onClick={() => setShowImportModal(false)} aria-label="Tutup dialog impor">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleUploadExcel}>
              <div
                className="upload-dropzone"
                role="button"
                tabIndex={0}
                aria-label={uploadFile ? `Pilih file Excel, saat ini ${uploadFile.name}` : 'Pilih file Excel'}
                onClick={() => fileInputRef.current.click()}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    fileInputRef.current.click();
                  }
                }}
              >
                <UploadCloud className="upload-icon" />
                <p style={{ fontWeight: 600, marginBottom: '4px' }}>
                  {uploadFile ? uploadFile.name : 'Klik untuk memilih file Excel (.xlsx / .xls)'}
                </p>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Data isi ulang: <strong>ID, Nama, Departement, Printer, Jenis Tinta, Tanggal</strong>
                </span>
                <input
                  type="file"
                  ref={fileInputRef}
                  style={{ display: 'none' }}
                  accept=".xlsx, .xls, .csv"
                  onChange={(e) => setUploadFile(e.target.files[0])}
                />
              </div>

              <div style={{ marginTop: '16px', padding: '12px', background: 'rgba(59, 130, 246, 0.1)', borderRadius: '10px', fontSize: '0.825rem' }}>
                <strong>Catatan:</strong> Impor hanya memperbarui tanggal dan riwayat printer yang sudah terdaftar; baris yang tidak cocok atau tidak memiliki warna akan dilewati. Kolom <strong>Printer</strong> berisi kode jenis tinta (003 atau 664), sedangkan <strong>Jenis Tinta</strong> berisi warna (Hitam, Magenta, Biru, atau Kuning). Kolom <strong>ID</strong> opsional dan tidak diimpor.
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowImportModal(false)}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn btn-success"
                  disabled={uploading}
                >
                  {uploading ? 'Mengunggah...' : 'Proses Impor Excel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: History Modal */}
      {showHistoryModal && editingItem && (
        <div className="modal-overlay">
          <div className="modal-content" role="dialog" aria-modal="true" aria-labelledby="history-modal-title">
            <div className="modal-header">
              <h2 id="history-modal-title">Riwayat Isi Ulang Printer</h2>
              <button className="close-btn" onClick={() => setShowHistoryModal(false)} aria-label="Tutup dialog riwayat">
                <X size={20} />
              </button>
            </div>

            <div style={{ marginBottom: '12px', fontSize: '0.9rem' }}>
              <strong>Jenis tinta:</strong> {editingItem.printer} ({editingItem.warna})<br />
              <strong>PIC:</strong> {editingItem.nama} ({editingItem.departement})
            </div>

            {historyData.length > 0 && (
              <div className="history-summary">
                <article>
                  <span>Total catatan pengisian</span>
                  <strong>{historyData.length}</strong>
                </article>
                <article>
                  <span>Rata-rata jeda antar pengisian</span>
                  <strong>
                    {averageRefillInterval === null
                      ? 'Belum cukup data'
                      : `${averageRefillInterval.toLocaleString('id-ID', { maximumFractionDigits: 1 })} hari`}
                  </strong>
                </article>
              </div>
            )}

            <div className="history-list">
              {orderedHistory.length === 0 ? (
                <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  Belum ada riwayat pengisian ulang.
                </div>
              ) : (
                orderedHistory.map((h, i) => {
                  const interval = i < orderedHistory.length - 1
                    ? getDaysBetweenDates(orderedHistory[i + 1].tanggal_refill, h.tanggal_refill)
                    : null;
                  return (
                    <div key={h.id || `${h.tanggal_refill}-${i}`} className="history-item">
                      <div className="history-entry">
                        <strong>{formatHistoryDate(h.tanggal_refill)}</strong>
                        <span>Nama: {h.nama || editingItem.nama}</span>
                        <span>Porsi: {refillPortionOptions.find((option) => option.value === Number(h.porsi_isi))?.label || 'Tidak tercatat'}</span>
                      </div>
                      <span className="history-interval">
                        {interval === null ? 'Catatan pertama' : `${interval} hari dari sebelumnya`}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            <div className="modal-actions">
              <button
                className="btn btn-secondary"
                onClick={() => setShowHistoryModal(false)}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
