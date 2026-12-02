import "./MemoryBank.css";
import { useEffect, useState } from "react";
import {
  Brain,
  Search,
  Plus,
  Folder,
  FolderPlus,
  Pencil,
  Trash2,
  ArrowRightLeft,
  X,
  RefreshCw,
  Archive,
  ArchiveRestore,
  CheckCircle2,
  ChevronLeft,
  ChevronRight
} from "lucide-react";

import api from "../services/api";

const categories = [
  "academics",
  "hobbies",
  "friends",
  "music",
  "preferences",
  "plans",
  "personal",
  "other"
];

const PAGE_SIZE = 12;

const getMemoryStatus = (memory) => {
  if (memory.status === "conflict") {
    return {
      label: "Conflict",
      className: "conflict"
    };
  }

  if (
    memory.status === "outdated" ||
    memory.timelineStatus === "previous"
  ) {
    return {
      label: "Historical",
      className: "historical"
    };
  }

  return {
    label: "Current",
    className: "current"
  };
};

const formatDate = (date) => {
  if (!date) return null;

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return null;
  }

  return parsedDate.toLocaleDateString();
};

export default function MemoryBank() {
  const [memories, setMemories] = useState([]);
  const [folders, setFolders] = useState([]);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [selectedFolder, setSelectedFolder] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const [page, setPage] = useState(1);

  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: PAGE_SIZE,
    totalPages: 0
  });

  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    archived: 0,
    folders: 0
  });

  const [showMemoryForm, setShowMemoryForm] = useState(false);
  const [editingMemory, setEditingMemory] = useState(null);

  const [form, setForm] = useState({
    title: "",
    summary: "",
    category: "other",
    folderId: ""
  });

  const [folderName, setFolderName] = useState("");
  const [showFolderForm, setShowFolderForm] = useState(false);

  const [showFolderModal, setShowFolderModal] = useState(false);
  const [activeFolder, setActiveFolder] = useState(null);
  const [folderAction, setFolderAction] = useState("rename");
  const [folderEditName, setFolderEditName] = useState("");
  const [folderActionLoading, setFolderActionLoading] = useState(false);

  const [clearingMemories, setClearingMemories] = useState(false);

  // LOAD FOLDERS
  const loadFolders = async () => {
    const response = await api.get("/memory-folders");
    setFolders(response.data.folders || []);
  };

  // LOAD MEMORY OVERVIEW STATISTICS
  const loadOverview = async () => {
    try {
      const [
        activeResponse,
        archivedResponse,
        folderResponse
      ] = await Promise.all([
        api.get("/memories", {
          params: {
            archived: "false",
            limit: 1
          }
        }),

        api.get("/memories", {
          params: {
            archived: "true",
            limit: 1
          }
        }),

        api.get("/memory-folders")
      ]);

      const active =
        activeResponse.data.pagination?.total || 0;

      const archived =
        archivedResponse.data.pagination?.total || 0;

      setStats({
        active,
        archived,
        total: active + archived,
        folders: folderResponse.data.folders?.length || 0
      });

      setFolders(folderResponse.data.folders || []);
    } catch (err) {
      console.error(
        "Unable to load memory statistics:",
        err
      );
    }
  };

  // LOAD MEMORIES WITH PAGINATION
  const loadMemories = async () => {
    setLoading(true);
    setError("");

    try {
      const params = {
        archived: String(showArchived),
        page,
        limit: PAGE_SIZE
      };

      if (search.trim()) {
        params.search = search.trim();
      }

      if (category) {
        params.category = category;
      }

      if (selectedFolder) {
        params.folderId = selectedFolder;
      }

      const response = await api.get("/memories", {
        params
      });

      const result = response.data;
      const paginationData = result.pagination || {};

      const totalPages = paginationData.totalPages || 0;

      // If deleting or archiving leaves the current page empty,
      // move back to the last available page.
      if (totalPages > 0 && page > totalPages) {
        setPage(totalPages);
        return;
      }

      if (totalPages === 0 && page !== 1) {
        setPage(1);
        return;
      }

      setMemories(result.memories || []);

      setPagination({
        total: paginationData.total || 0,
        page: paginationData.page || page,
        limit: paginationData.limit || PAGE_SIZE,
        totalPages
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load memories."
      );
    } finally {
      setLoading(false);
    }
  };

  // INITIAL DATA LOADING
  useEffect(() => {
    loadFolders().catch(() => {
      setError("Unable to load memory folders.");
    });

    loadOverview();
  }, []);

  // RELOAD MEMORIES WHEN FILTERS OR PAGE CHANGE
  useEffect(() => {
    loadMemories();
  }, [
    search,
    category,
    selectedFolder,
    showArchived,
    page
  ]);

  // OPEN ADD MEMORY FORM
  const openAddForm = () => {
    setEditingMemory(null);

    setForm({
      title: "",
      summary: "",
      category: "other",
      folderId: ""
    });

    setShowMemoryForm(true);
  };

  // OPEN EDIT MEMORY FORM
  const openEditForm = (memory) => {
    setEditingMemory(memory);

    setForm({
      title: memory.title || "",
      summary: memory.summary || "",
      category: memory.category || "other",
      folderId:
        typeof memory.folderId === "object"
          ? memory.folderId?._id || ""
          : memory.folderId || ""
    });

    setShowMemoryForm(true);
  };

  // SAVE MEMORY
  const saveMemory = async (event) => {
    event.preventDefault();

    const payload = {
      ...form,
      folderId: form.folderId || null
    };

    try {
      if (editingMemory) {
        await api.put(
          `/memories/${editingMemory._id}`,
          payload
        );
      } else {
        await api.post("/memories", payload);
      }

      setShowMemoryForm(false);
      setEditingMemory(null);

      // New memories should be visible on the first page.
      if (!editingMemory) {
        setPage(1);
      }

      await loadOverview();
      await loadMemories();
    } catch (err) {
      alert(
        err.response?.data?.message ||
        "Unable to save memory."
      );
    }
  };

  // ARCHIVE OR RESTORE MEMORY
  const toggleArchiveMemory = async (memory) => {
    const nextArchivedState = !memory.isArchived;

    try {
      await api.patch(
        `/memories/${memory._id}/archive`,
        {
          isArchived: nextArchivedState
        }
      );

      await loadOverview();
      await loadMemories();
    } catch (err) {
      alert(
        err.response?.data?.message ||
        "Unable to update memory archive status."
      );
    }
  };

  // DELETE INDIVIDUAL MEMORY
  const deleteMemory = async (id) => {
    if (
      !window.confirm(
        "Delete this memory permanently?"
      )
    ) {
      return;
    }

    try {
      await api.delete(`/memories/${id}`);

      await loadOverview();
      await loadMemories();
    } catch (err) {
      alert(
        err.response?.data?.message ||
        "Unable to delete memory."
      );
    }
  };

  // CLEAR ALL MEMORIES
  const clearAllMemories = async () => {
    const confirmed = window.confirm(
      "Are you sure you want to permanently delete ALL your memories, including archived memories? This action cannot be undone. Your folders and conversations will remain."
    );

    if (!confirmed) return;

    try {
      setClearingMemories(true);

      const response = await api.delete("/memories");

      setSearch("");
      setCategory("");
      setSelectedFolder("");
      setShowArchived(false);
      setPage(1);

      await loadOverview();

      alert(
        `${response.data.deletedCount} memories deleted successfully.`
      );
    } catch (err) {
      alert(
        err.response?.data?.message ||
        "Unable to clear memories."
      );
    } finally {
      setClearingMemories(false);
    }
  };

  // MOVE MEMORY TO ANOTHER FOLDER
  const moveMemory = async (memory) => {
    const destination = window.prompt(
      "Enter the destination folder name, or leave empty for uncategorized:",
      ""
    );

    if (destination === null) return;

    const folder = folders.find(
      (item) =>
        item.name.toLowerCase() ===
        destination.trim().toLowerCase()
    );

    if (destination.trim() && !folder) {
      alert("Folder not found. Please create it first.");
      return;
    }

    try {
      await api.patch(
        `/memories/${memory._id}/move`,
        {
          folderId: folder?._id || null
        }
      );

      await loadMemories();
    } catch (err) {
      alert(
        err.response?.data?.message ||
        "Unable to move memory."
      );
    }
  };

  // CREATE FOLDER
  const createFolder = async (event) => {
    event.preventDefault();

    if (!folderName.trim()) return;

    try {
      await api.post("/memory-folders", {
        name: folderName.trim()
      });

      setFolderName("");
      setShowFolderForm(false);

      await loadFolders();
      await loadOverview();
    } catch (err) {
      alert(
        err.response?.data?.message ||
        "Unable to create folder."
      );
    }
  };

  // OPEN FOLDER MANAGEMENT MODAL
  const manageFolder = (folder) => {
    setActiveFolder(folder);
    setFolderAction("rename");
    setFolderEditName(folder.name);
    setShowFolderModal(true);
  };

  // HANDLE FOLDER ACTION
  const handleFolderAction = async (event) => {
    event.preventDefault();

    if (!activeFolder) return;

    try {
      setFolderActionLoading(true);

      if (folderAction === "rename") {
        if (!folderEditName.trim()) {
          alert("Please enter a folder name.");
          return;
        }

        await api.put(
          `/memory-folders/${activeFolder._id}`,
          {
            name: folderEditName.trim()
          }
        );
      }

      if (folderAction === "delete") {
        await api.delete(
          `/memory-folders/${activeFolder._id}`
        );

        if (selectedFolder === activeFolder._id) {
          setSelectedFolder("");
          setPage(1);
        }
      }

      setShowFolderModal(false);
      setActiveFolder(null);

      await loadFolders();
      await loadOverview();
      await loadMemories();

    } catch (err) {
      alert(
        err.response?.data?.message ||
        "Unable to complete folder action."
      );
    } finally {
      setFolderActionLoading(false);
    }
  };

  // CHANGE PAGE
  const changePage = (nextPage) => {
    if (
      nextPage < 1 ||
      nextPage > pagination.totalPages ||
      nextPage === page
    ) {
      return;
    }

    setPage(nextPage);
  };

  // REFRESH DATA
  const refreshData = () => {
    loadMemories();
    loadOverview();
  };

  return (
    <div className="section-page memory-page">

      {/* HEADER */}
      <div className="memory-header">
        <div>
          <div className="memory-heading">
            <Brain size={28} />
            <h1>Memory Bank</h1>
          </div>

          <p>
            Your personal knowledge, preferences and important memories.
          </p>
        </div>

        <div className="memory-header-actions">
          <button
            className="memory-danger-btn"
            onClick={clearAllMemories}
            disabled={clearingMemories}
          >
            <Trash2 size={17} />
            {clearingMemories
              ? "Clearing..."
              : "Clear All"}
          </button>

          <button
            className="memory-primary-btn"
            onClick={openAddForm}
          >
            <Plus size={18} />
            Add Memory
          </button>
        </div>
      </div>

      {/* MEMORY OVERVIEW */}
      <div className="memory-stats-grid">

        <div className="memory-stat-card">
          <div className="memory-stat-icon">
            <Brain size={22} />
          </div>

          <div>
            <p>Total Memories</p>
            <h2>{stats.total}</h2>
          </div>
        </div>

        <div className="memory-stat-card">
          <div className="memory-stat-icon">
            <CheckCircle2 size={22} />
          </div>

          <div>
            <p>Active Memories</p>
            <h2>{stats.active}</h2>
          </div>
        </div>

        <div className="memory-stat-card">
          <div className="memory-stat-icon">
            <Archive size={22} />
          </div>

          <div>
            <p>Archived Memories</p>
            <h2>{stats.archived}</h2>
          </div>
        </div>

        <div className="memory-stat-card">
          <div className="memory-stat-icon">
            <Folder size={22} />
          </div>

          <div>
            <p>Folders</p>
            <h2>{stats.folders}</h2>
          </div>
        </div>

      </div>

      {/* SEARCH AND FILTERS */}
      <div className="memory-toolbar">

        <div className="memory-search">
          <Search size={18} />

          <input
            type="text"
            placeholder="Search your memories..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setSelectedFolder("");
            setPage(1);
          }}
        >
          <option value="">All Categories</option>

          {categories.map((item) => (
            <option key={item} value={item}>
              {item.charAt(0).toUpperCase() + item.slice(1)}
            </option>
          ))}
        </select>

        <button
          className={`memory-icon-btn ${
            showArchived ? "selected" : ""
          }`}
          onClick={() => {
            setShowArchived((previous) => !previous);
            setSelectedFolder("");
            setCategory("");
            setPage(1);
          }}
          title={
            showArchived
              ? "View active memories"
              : "View archived memories"
          }
        >
          {showArchived ? (
            <ArchiveRestore size={18} />
          ) : (
            <Archive size={18} />
          )}

          <span>
            {showArchived ? "Archived" : "Archive"}
          </span>
        </button>

        <button
          className="memory-icon-btn"
          onClick={refreshData}
          title="Refresh"
        >
          <RefreshCw size={18} />
        </button>

      </div>

      {/* MAIN CONTENT */}
      <div className="memory-content">

        {/* FOLDERS SIDEBAR */}
        <aside className="memory-folders">

          <div className="memory-folder-heading">
            <h3>Folders</h3>

            <button
              className="memory-icon-btn"
              onClick={() =>
                setShowFolderForm(!showFolderForm)
              }
              title="Create folder"
            >
              <FolderPlus size={18} />
            </button>
          </div>

          {showFolderForm && (
            <form
              onSubmit={createFolder}
              className="folder-create-form"
            >
              <input
                value={folderName}
                onChange={(e) =>
                  setFolderName(e.target.value)
                }
                placeholder="Folder name"
                required
              />

              <button type="submit">
                Create
              </button>
            </form>
          )}

          <button
            className={`memory-folder-item ${
              !selectedFolder ? "selected" : ""
            }`}
            onClick={() => {
              setSelectedFolder("");
              setCategory("");
              setPage(1);
            }}
          >
            <Brain size={17} />
            <span>All Memories</span>
          </button>

          {folders.map((folder) => (
            <div
              key={folder._id}
              className={`memory-folder-item ${
                selectedFolder === folder._id
                  ? "selected"
                  : ""
              }`}
            >
              <button
                className="memory-folder-select"
                onClick={() => {
                  setSelectedFolder(folder._id);
                  setCategory("");
                  setPage(1);
                }}
              >
                <Folder size={17} />
                <span>{folder.name}</span>
              </button>

              <button
                className="memory-folder-manage"
                onClick={() => manageFolder(folder)}
                title="Manage folder"
              >
                <Pencil size={15} />
              </button>
            </div>
          ))}

        </aside>

        {/* MEMORY LIST */}
        <section className="memory-list">

          <div className="memory-list-heading">
            <div>
              <h2>
                {selectedFolder
                  ? folders.find(
                      (f) => f._id === selectedFolder
                    )?.name
                  : category
                    ? category.charAt(0).toUpperCase() +
                      category.slice(1)
                    : showArchived
                      ? "Archived Memories"
                      : "All Memories"}
              </h2>

              <p>
                {pagination.total} memories found
              </p>
            </div>
          </div>

          {loading ? (
            <p className="memory-status">
              Loading memories...
            </p>
          ) : error ? (
            <p className="memory-status memory-error">
              {error}
            </p>
          ) : memories.length === 0 ? (
            <div className="memory-empty">
              <Brain size={42} />

              <h3>No memories found</h3>

              <p>
                Memories from your conversations will appear here.
                You can also add them manually.
              </p>

              <button
                className="memory-primary-btn"
                onClick={openAddForm}
              >
                <Plus size={17} />
                Add your first memory
              </button>
            </div>
          ) : (
            <>
              <div className="memory-grid">

                {memories.map((memory) => {
                  const status = getMemoryStatus(memory);
                  const validFrom = formatDate(memory.validFrom);
                  const validUntil = formatDate(memory.validUntil);

                  return (
                    <article
                      className="memory-card"
                      key={memory._id}
                    >

                      <div className="memory-card-top">

                        <div className="memory-card-labels">
                          <span className="memory-category">
                            {memory.category}
                          </span>

                          <span
                            className={`memory-timeline-status ${status.className}`}
                          >
                            {status.label}
                          </span>
                        </div>

                        <div className="memory-actions">

                          <button
                            onClick={() => openEditForm(memory)}
                            title="Edit memory"
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            onClick={() => moveMemory(memory)}
                            title="Move memory"
                          >
                            <ArrowRightLeft size={16} />
                          </button>

                          <button
                            onClick={() =>
                              toggleArchiveMemory(memory)
                            }
                            title={
                              memory.isArchived
                                ? "Restore memory"
                                : "Archive memory"
                            }
                          >
                            {memory.isArchived ? (
                              <ArchiveRestore size={16} />
                            ) : (
                              <Archive size={16} />
                            )}
                          </button>

                          <button
                            onClick={() =>
                              deleteMemory(memory._id)
                            }
                            title="Delete memory"
                          >
                            <Trash2 size={16} />
                          </button>

                        </div>
                      </div>

                      <h3>{memory.title}</h3>

                      <p>{memory.summary}</p>

                      <div className="memory-card-footer">
                        <Folder size={14} />

                        <span>
                          {memory.folderId?.name ||
                            "Uncategorized"}
                        </span>
                      </div>

                      {(validFrom || validUntil) && (
                        <div className="memory-timeline-dates">

                          {validFrom && (
                            <span>From: {validFrom}</span>
                          )}

                          {validUntil && (
                            <span>Until: {validUntil}</span>
                          )}

                        </div>
                      )}

                    </article>
                  );
                })}

              </div>

              {/* PAGINATION */}
              {pagination.totalPages > 1 && (
                <div className="memory-pagination">

                  <button
                    className="memory-page-btn"
                    onClick={() => changePage(page - 1)}
                    disabled={page <= 1 || loading}
                    title="Previous page"
                  >
                    <ChevronLeft size={18} />
                    <span>Previous</span>
                  </button>

                  <div className="memory-page-info">
                    <span>
                      Page <strong>{page}</strong> of{" "}
                      <strong>{pagination.totalPages}</strong>
                    </span>

                    <span className="memory-page-total">
                      {pagination.total} total memories
                    </span>
                  </div>

                  <button
                    className="memory-page-btn"
                    onClick={() => changePage(page + 1)}
                    disabled={
                      page >= pagination.totalPages || loading
                    }
                    title="Next page"
                  >
                    <span>Next</span>
                    <ChevronRight size={18} />
                  </button>

                </div>
              )}
            </>
          )}

        </section>
      </div>

      {/* FOLDER MANAGEMENT MODAL */}
      {showFolderModal && activeFolder && (
        <div className="memory-modal-overlay">
          <form
            className="memory-modal folder-management-modal"
            onSubmit={handleFolderAction}
          >
            <div className="memory-modal-header">
              <h2>Manage Folder</h2>

              <button
                type="button"
                onClick={() => setShowFolderModal(false)}
                disabled={folderActionLoading}
              >
                <X size={20} />
              </button>
            </div>

            <div className="folder-action-switch">
              <button
                type="button"
                className={
                  folderAction === "rename" ? "active" : ""
                }
                onClick={() => setFolderAction("rename")}
              >
                <Pencil size={14} />
                Rename
              </button>

              <button
                type="button"
                className={
                  folderAction === "delete"
                    ? "active danger"
                    : ""
                }
                onClick={() => setFolderAction("delete")}
              >
                <Trash2 size={14} />
                Delete
              </button>
            </div>

            {folderAction === "rename" ? (
              <>
                <p className="folder-modal-description">
                  Change the name of your folder.
                </p>

                <label>Folder Name</label>

                <input
                  value={folderEditName}
                  onChange={(e) =>
                    setFolderEditName(e.target.value)
                  }
                  placeholder="Enter folder name"
                  maxLength={100}
                  required
                  autoFocus
                />
              </>
            ) : (
              <div className="folder-delete-warning">
                <Archive size={28} />

                <h3>Delete "{activeFolder.name}"?</h3>

                <p>
                  The folder will be deleted, but its memories
                  will be preserved and moved to Uncategorized.
                </p>
              </div>
            )}

            <div className="memory-modal-actions">
              <button
                type="button"
                className="memory-cancel-btn"
                onClick={() => setShowFolderModal(false)}
                disabled={folderActionLoading}
              >
                Cancel
              </button>

              <button
                type="submit"
                className={
                  folderAction === "delete"
                    ? "memory-danger-btn"
                    : "memory-primary-btn"
                }
                disabled={folderActionLoading}
              >
                {folderActionLoading
                  ? "Please wait..."
                  : folderAction === "rename"
                    ? "Save Changes"
                    : "Delete Folder"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD / EDIT MEMORY MODAL */}
      {showMemoryForm && (
        <div className="memory-modal-overlay">

          <form
            className="memory-modal"
            onSubmit={saveMemory}
          >

            <div className="memory-modal-header">
              <h2>
                {editingMemory
                  ? "Edit Memory"
                  : "Add Memory"}
              </h2>

              <button
                type="button"
                onClick={() => setShowMemoryForm(false)}
              >
                <X size={20} />
              </button>
            </div>

            <label>Title</label>

            <input
              value={form.title}
              onChange={(e) =>
                setForm({
                  ...form,
                  title: e.target.value
                })
              }
              maxLength={200}
              required
            />

            <label>Summary</label>

            <textarea
              value={form.summary}
              onChange={(e) =>
                setForm({
                  ...form,
                  summary: e.target.value
                })
              }
              maxLength={5000}
              rows={5}
              required
            />

            <label>Category</label>

            <select
              value={form.category}
              onChange={(e) =>
                setForm({
                  ...form,
                  category: e.target.value
                })
              }
            >
              {categories.map((item) => (
                <option key={item} value={item}>
                  {item.charAt(0).toUpperCase() +
                    item.slice(1)}
                </option>
              ))}
            </select>

            <label>Folder</label>

            <select
              value={form.folderId}
              onChange={(e) =>
                setForm({
                  ...form,
                  folderId: e.target.value
                })
              }
            >
              <option value="">
                Uncategorized
              </option>

              {folders.map((folder) => (
                <option
                  key={folder._id}
                  value={folder._id}
                >
                  {folder.name}
                </option>
              ))}
            </select>

            <div className="memory-modal-actions">

              <button
                type="button"
                className="memory-cancel-btn"
                onClick={() => setShowMemoryForm(false)}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="memory-primary-btn"
              >
                Save Memory
              </button>

            </div>

          </form>
        </div>
      )}

    </div>
  );
}
