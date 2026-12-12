import { initializeApp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  sendPasswordResetEmail, signOut, onAuthStateChanged, updatePassword
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import {
  getFirestore, doc, setDoc, getDoc, collection, query, getDocs,
  addDoc, serverTimestamp, orderBy, limit, deleteDoc, where, onSnapshot, updateDoc, arrayUnion
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyC0v2RWJvF03HHnK2Upv134Ik8eScYE1AU",
  authDomain: "niru-study-notes.firebaseapp.com",
  projectId: "niru-study-notes",
  storageBucket: "niru-study-notes.firebasestorage.app",
  messagingSenderId: "497405407178",
  appId: "1:497405407178:web:f3a7398d172e5381112933",
  measurementId: "G-5KCS77Y8QC"
};

const ADMIN_UID = "Kbh5nTxWNgf2ObLIXfGhJ5O4YfG3";
const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);

let profile = null, selectedStudentStatus = "pending", studentSemester = "All", adminSemester = "All";
let presenceTimer = null, presenceRefreshTimer = null, cachedStudents = [];
const ONLINE_WINDOW_MS = 90 * 1000;

const ALL_APP_VIEWS = [
  "authView",
  "studentView",
  "adminView",
  "musicCollectionView",
  "resultsPageView",
  "notificationsView",
  "passwordSettingsView",
  "adminNotificationsView",
  "adminMaterialsUpdatesView",
  "adminWhatsappLinkView",
  "adminLoginHistoryView"
];

function notice(message, error = false) {
  const n = $("notice");
  if (!n) return;
  n.textContent = message;
  n.className = "notice show" + (error ? " error" : "");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function safe(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function showForm(which) {
  ["loginForm", "registerForm", "forgotForm"].forEach(id => $(id)?.classList.toggle("hidden", id !== which));
  if ($("authTitle")) {
    $("authTitle").textContent = which === "loginForm" ? "Student Login" : which === "registerForm" ? "Create an account" : "Forgot password";
  }
  if ($("authDescription")) {
    $("authDescription").textContent = which === "loginForm" ? "Sign in using your registered email address and password." : "";
  }
  if ($("notice")) $("notice").className = "notice";
}

function hideAllStudentSubViews() {
  ["studentView", "musicCollectionView", "resultsPageView", "notificationsView", "passwordSettingsView"].forEach(id => {
    $(id)?.classList.add("hidden");
  });
}

function showView(which) {
  ALL_APP_VIEWS.forEach(id => {
    $(id)?.classList.toggle("hidden", id !== which);
  });
  document.body.classList.toggle("auth-mode", which === "authView");
  if (typeof syncMiniPlayerAcrossViews === "function") {
    syncMiniPlayerAcrossViews(which);
  }
}

function returnToPrimaryDashboard() {
  if (isAdmin(auth.currentUser)) {
    showView("adminView");
  } else {
    showView("studentView");
  }
}

function updateHeaderMenuRole(adminMode) {
  document.querySelectorAll(".admin-only-menu").forEach(el => el.classList.toggle("hidden", !adminMode));
}

function openHeaderMenu() {
  updateHeaderMenuRole(isAdmin(auth.currentUser));
  $("headerMenuBackdrop")?.classList.remove("hidden");
  $("headerMenuDropdown")?.classList.remove("hidden");
}

function closeHeaderMenu() {
  $("headerMenuBackdrop")?.classList.add("hidden");
  $("headerMenuDropdown")?.classList.add("hidden");
}

function validPhone(p) {
  return /^[6-9]\d{9}$/.test(p);
}

function err(e) {
  const m = {
    "auth/email-already-in-use": "This email is already registered.",
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/weak-password": "Use at least 8 characters for your password.",
    "auth/too-many-requests": "Too many attempts. Please wait and try again.",
    "auth/network-request-failed": "Network error. Check your internet connection.",
    "permission-denied": "Firestore denied the action. Check that the supplied rules are published."
  };
  return m[e.code] || e.message || "Something went wrong.";
}

async function getProfile(uid) {
  const s = await getDoc(doc(db, "users", uid));
  return s.exists() ? { uid, ...s.data() } : null;
}

function isAdmin(u) {
  return !!u && u.uid === ADMIN_UID;
}

function semesterButtons(target, selected, callback) {
  const el = $(target);
  if (!el) return;
  el.innerHTML = ["All", 1, 2, 3, 4, 5, 6]
    .map(v => `<button class="tab ${String(v) === String(selected) ? "active" : ""}" data-sem="${v}">${v === "All" ? "All" : "Semester " + v}</button>`)
    .join("");
  el.querySelectorAll("button").forEach(b => (b.onclick = () => callback(b.dataset.sem)));
}

async function readMaterials() {
  const snap = await getDocs(query(collection(db, "materials"), orderBy("createdAt", "desc"), limit(200)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

function renderMaterialCards(target, items, semester, admin = false) {
  const el = $(target);
  if (!el) return;
  const filtered = items.filter(m => semester === "All" || String(m.semester) === String(semester));
  el.innerHTML = filtered.length
    ? filtered.map(m => `<article class="material-card"><h3>${safe(m.title)}</h3><p class="muted">Semester ${safe(m.semester)}</p><a href="${safe(m.url)}" target="_blank" rel="noopener">Open PDF ↗</a>${admin ? ` <button class="danger" data-delete-material="${safe(m.id)}">Delete</button>` : ""}</article>`).join("")
    : '<div class="list-item">No study materials published for this semester yet.</div>';
}

async function renderStudent(profileData) {
  profile = profileData;
  updateHeaderMenuRole(false);
  $("studentWelcome").textContent = profileData.name || "Student account";
  $("studentEmail").textContent = profileData.email || "";
  const approved = profileData.status === "approved";
  $("studentStatus").textContent = approved ? "Approved" : `Account ${profileData.status || "pending"}`;
  $("studentStatus").className = "status " + (approved ? "approved" : "");
  showView("studentView");
  $("studentMaterials").innerHTML = '<div class="list-item">Loading study materials…</div>';
  const bindSemesterTabs = () => {
    semesterButtons("studentSemesterTabs", studentSemester, v => {
      studentSemester = v;
      bindSemesterTabs();
      if (window.__studentMaterials) renderMaterialCards("studentMaterials", window.__studentMaterials, studentSemester);
    });
  };
  bindSemesterTabs();
  if (!approved) {
    $("studentMaterials").innerHTML = '<div class="list-item">Your account is awaiting approval.</div>';
    return;
  }
  try {
    const materials = await readMaterials();
    window.__studentMaterials = materials;
    renderMaterialCards("studentMaterials", materials, studentSemester);
  } catch (ex) {
    $("studentMaterials").innerHTML = `<div class="list-item">${safe(err(ex))}</div>`;
  }
}

async function renderAdmin(preserveActiveView = false) {
  updateHeaderMenuRole(true);
  if (!preserveActiveView) {
    showView("adminView");
  }
  if ($("adminWelcome")) $("adminWelcome").textContent = "Administrator account";
  if ($("adminEmail")) $("adminEmail").textContent = auth.currentUser?.email || "";
  const [users, presenceSnap, materials] = await Promise.all([
    getDocs(query(collection(db, "users"), limit(500))),
    getDocs(query(collection(db, "presence"), limit(500))),
    readMaterials()
  ]);
  const students = users.docs.map(d => ({ uid: d.id, ...d.data() })).filter(u => u.role === "student");
  cachedStudents = students;
  const pending = students.filter(s => s.status === "pending"),
    approved = students.filter(s => s.status === "approved"),
    rejected = students.filter(s => s.status === "rejected");
  if ($("studentCounts")) {
    $("studentCounts").textContent = `Pending: ${pending.length}  ·  Approved: ${approved.length}  ·  Rejected: ${rejected.length}`;
  }
  const shown = students.filter(s => s.status === selectedStudentStatus);
  if ($("studentList")) {
    $("studentList").innerHTML = shown.length
      ? shown.map(s => `<div class="list-item"><div><strong>${safe(s.name)}</strong><p>${safe(s.email)}</p><p>UID: ${safe(s.uid)}</p></div><div class="actions">${s.status === "pending" ? `<button class="approve" data-review="${safe(s.uid)}" data-status="approved">Approve</button><button class="danger" data-review="${safe(s.uid)}" data-status="rejected">Reject</button>` : ""}<details class="student-menu"><summary aria-label="Student options">⋮</summary><div class="student-menu-items"><button type="button" data-student-info="${safe(s.uid)}">Information</button><button type="button" data-student-edit="${safe(s.uid)}">Edit details</button>${s.status !== "pending" ? `<button type="button" data-review="${safe(s.uid)}" data-status="pending">Move to Pending</button>` : ""}<button type="button" class="menu-delete" data-student-delete="${safe(s.uid)}">Delete profile</button></div></details></div></div>`).join("")
      : '<div class="list-item">No students in this category.</div>';
  }
  const presenceMap = new Map(presenceSnap.docs.map(d => [d.id, d.data()]));
  const onlineNow = approved.filter(s => isOnline(presenceMap.get(s.uid))).length;
  if ($("presenceTotal")) $("presenceTotal").textContent = String(approved.length);
  if ($("presenceOnline")) $("presenceOnline").textContent = String(onlineNow);
  if ($("presenceOffline")) $("presenceOffline").textContent = String(Math.max(0, approved.length - onlineNow));
  const draw = () => {
    semesterButtons("adminSemesterTabs", adminSemester, v => {
      adminSemester = v;
      draw();
    });
    renderMaterialCards("adminMaterialCards", materials, adminSemester, false);
  };
  draw();
  if ($("adminMaterials")) {
    $("adminMaterials").innerHTML = materials.length
      ? materials.map(m => `<div class="list-item"><div><strong>${safe(m.title)}</strong><p>Semester ${safe(m.semester)}</p></div><div class="actions"><a href="${safe(m.url)}" target="_blank" rel="noopener">Open PDF</a><button class="danger" data-delete-material="${safe(m.id)}">Delete</button></div></div>`).join("")
      : '<div class="list-item">No materials added yet.</div>';
  }
  await Promise.all([loadAdminNotifications(), loadWhatsappChannelLink()]);
}

async function recordLogin(user) {
  await addDoc(collection(db, "loginHistory"), { uid: user.uid, email: user.email || "", at: serverTimestamp() });
}

async function updatePresence(user, studentProfile = profile) {
  await setDoc(doc(db, "presence", user.uid), { uid: user.uid, name: studentProfile?.name || "Student", email: user.email || "", lastSeen: serverTimestamp() }, { merge: true });
}

function onPresenceVisible() {
  if (document.visibilityState === "visible" && auth.currentUser && !isAdmin(auth.currentUser)) {
    updatePresence(auth.currentUser, profile).catch(console.warn);
  }
}

function startPresence(user, studentProfile) {
  stopPresence();
  profile = studentProfile;
  updatePresence(user, studentProfile).catch(console.warn);
  presenceTimer = setInterval(() => updatePresence(user, studentProfile).catch(console.warn), 30000);
  document.addEventListener("visibilitychange", onPresenceVisible);
}

function stopPresence() {
  if (presenceTimer) {
    clearInterval(presenceTimer);
    presenceTimer = null;
  }
  document.removeEventListener("visibilitychange", onPresenceVisible);
}

function isOnline(p) {
  const t = p?.lastSeen?.toDate?.()?.getTime?.();
  return !!t && (Date.now() - t) < ONLINE_WINDOW_MS;
}

async function showPresenceList(which) {
  $("presenceDetail").classList.remove("hidden");
  $("studentHistoryPanel").classList.add("hidden");
  const list = $("presenceDetailList");
  list.innerHTML = '<div class="list-item">Loading students…</div>';
  try {
    const [us, ps] = await Promise.all([getDocs(query(collection(db, "users"), limit(500))), getDocs(query(collection(db, "presence"), limit(500)))]);
    cachedStudents = us.docs.map(d => ({ uid: d.id, ...d.data() })).filter(s => s.role === "student" && s.status === "approved");
    const pm = new Map(ps.docs.map(d => [d.id, d.data()]));
    const arr = which === "all" ? cachedStudents : cachedStudents.filter(s => isOnline(pm.get(s.uid)) === (which === "online"));
    $("presenceDetailTitle").textContent = `${which === "all" ? "All approved" : which === "online" ? "Online" : "Offline"} students (${arr.length})`;
    list.innerHTML = arr.length
      ? arr.map(s => `<button class="student-presence-row" data-student-history="${safe(s.uid)}"><span><strong>${safe(s.name || "Student")}</strong><small>${safe(s.phone || s.email || "")}</small></span><span class="presence-dot ${isOnline(pm.get(s.uid)) ? "online" : "offline"}">${isOnline(pm.get(s.uid)) ? "Online" : "Offline"} · View history →</span></button>`).join("")
      : '<div class="list-item">No students in this category.</div>';
  } catch (e) {
    list.innerHTML = `<div class="list-item">${safe(err(e))}</div>`;
  }
}

async function showStudentHistory(uid) {
  $("presenceDetail").classList.add("hidden");
  $("studentHistoryPanel").classList.remove("hidden");
  const s = cachedStudents.find(x => x.uid === uid);
  $("studentHistoryTitle").textContent = `Login history: ${s?.name || "Student"}`;
  const list = $("studentHistoryList");
  list.innerHTML = '<div class="list-item">Loading the latest 20 records…</div>';
  try {
    const snap = await getDocs(query(collection(db, "loginHistory"), where("uid", "==", uid)));
    const records = snap.docs.map(d => d.data()).sort((a, b) => (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0)).slice(0, 20);
    list.innerHTML = records.map((x, i) => {
      const dt = x.at?.toDate?.().toLocaleString() || "Time unavailable";
      return `<div class="history-row"><span class="history-number">${i + 1}</span><div><strong>${safe(dt)}</strong><small>${safe(x.email || s?.email || "")}</small></div></div>`;
    }).join("") || '<div class="list-item">No login history recorded for this student yet.</div>';
  } catch (e) {
    list.innerHTML = `<div class="list-item">${safe(err(e))}</div>`;
  }
}

// Hamburger Menu & Sub-Views Navigation
$("headerMenuBtn")?.addEventListener("click", () => {
  const isHidden = $("headerMenuDropdown")?.classList.contains("hidden");
  if (isHidden) openHeaderMenu();
  else closeHeaderMenu();
});
$("headerMenuBackdrop")?.addEventListener("click", closeHeaderMenu);

$("menuHomeOption")?.addEventListener("click", () => {
  closeHeaderMenu();
  returnToPrimaryDashboard();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

$("menuMusicOption")?.addEventListener("click", () => {
  closeHeaderMenu();
  renderSongCollectionList();
  showView("musicCollectionView");
  window.scrollTo({ top: 0, behavior: "smooth" });
});

$("menuResultsOption")?.addEventListener("click", async () => {
  closeHeaderMenu();
  showView("resultsPageView");
  await loadWhatsappChannelLink();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

$("menuPasswordOption")?.addEventListener("click", () => {
  closeHeaderMenu();
  showView("passwordSettingsView");
  window.scrollTo({ top: 0, behavior: "smooth" });
});

// Administrator Three-Line Menu (☰) Options (Opens dedicated full interfaces)
$("menuAdminNotifUpdatesOption")?.addEventListener("click", async () => {
  closeHeaderMenu();
  if (!isAdmin(auth.currentUser)) return;
  showView("adminNotificationsView");
  window.scrollTo({ top: 0, behavior: "smooth" });
  await loadAdminNotifications();
});

$("menuAdminMaterialsUpdatesOption")?.addEventListener("click", async () => {
  closeHeaderMenu();
  if (!isAdmin(auth.currentUser)) return;
  showView("adminMaterialsUpdatesView");
  window.scrollTo({ top: 0, behavior: "smooth" });
  await renderAdmin(true);
});

$("menuAdminWhatsappLinkOption")?.addEventListener("click", async () => {
  closeHeaderMenu();
  if (!isAdmin(auth.currentUser)) return;
  showView("adminWhatsappLinkView");
  window.scrollTo({ top: 0, behavior: "smooth" });
  await loadWhatsappChannelLink();
});

$("menuAdminLoginHistoryOption")?.addEventListener("click", async () => {
  closeHeaderMenu();
  if (!isAdmin(auth.currentUser)) return;
  showView("adminLoginHistoryView");
  window.scrollTo({ top: 0, behavior: "smooth" });
  await renderAdmin(true);
});

$("menuSignOutOption")?.addEventListener("click", async () => {
  closeHeaderMenu();
  stopTrackPlayback();
  await signOut(auth);
  profile = null;
  showView("authView");
  showForm("loginForm");
});

$("headerNotifBtn")?.addEventListener("click", async () => {
  closeHeaderMenu();
  if (isAdmin(auth.currentUser)) {
    showView("adminNotificationsView");
    window.scrollTo({ top: 0, behavior: "smooth" });
    await loadAdminNotifications();
    return;
  }
  showView("notificationsView");
  await loadStudentNotifications();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

$("headerMsgBtn")?.addEventListener("click", () => {
  closeHeaderMenu();
  ensureChatUI();
  toggleChat(true);
});

$("closeMusicSectionBtn")?.addEventListener("click", returnToPrimaryDashboard);
$("closeResultsSectionBtn")?.addEventListener("click", returnToPrimaryDashboard);
$("closeNotificationsBtn")?.addEventListener("click", returnToPrimaryDashboard);
$("closePasswordSectionBtn")?.addEventListener("click", returnToPrimaryDashboard);

$("closeAdminNotifUpdatesBtn")?.addEventListener("click", returnToPrimaryDashboard);
$("closeAdminMaterialsUpdatesBtn")?.addEventListener("click", returnToPrimaryDashboard);
$("closeAdminWhatsappLinkBtn")?.addEventListener("click", returnToPrimaryDashboard);
$("closeAdminLoginHistoryBtn")?.addEventListener("click", returnToPrimaryDashboard);

// Notifications & WhatsApp Link Helpers
async function loadStudentNotifications() {
  const list = $("studentNotificationsList");
  if (!list) return;
  list.innerHTML = '<div class="list-item">Loading notifications…</div>';
  try {
    const snap = await getDocs(query(collection(db, "notifications"), orderBy("createdAt", "desc"), limit(30)));
    list.innerHTML = snap.empty
      ? '<div class="list-item">No notifications from Admin yet.</div>'
      : snap.docs.map(d => {
          const n = d.data();
          const dt = n.createdAt?.toDate?.().toLocaleString() || "";
          return `<div class="list-item"><div><strong>${safe(n.title)}</strong><p>${safe(n.message)}</p><small class="muted">${safe(dt)}</small></div></div>`;
        }).join("");
  } catch (ex) {
    list.innerHTML = `<div class="list-item">${safe(err(ex))}</div>`;
  }
}

async function loadAdminNotifications() {
  const list = $("adminNotificationsList");
  if (!list) return;
  try {
    const snap = await getDocs(query(collection(db, "notifications"), orderBy("createdAt", "desc"), limit(20)));
    list.innerHTML = snap.empty
      ? '<div class="list-item">No notifications sent yet.</div>'
      : snap.docs.map(d => {
          const n = d.data();
          return `<div class="list-item"><div><strong>${safe(n.title)}</strong><p>${safe(n.message)}</p></div><button class="danger" data-delete-notif="${safe(d.id)}">Delete</button></div>`;
        }).join("");
  } catch (ex) {
    list.innerHTML = `<div class="list-item">${safe(err(ex))}</div>`;
  }
}

async function loadWhatsappChannelLink() {
  const btn = $("joinWhatsappBtn");
  const unavail = $("whatsappUnavailableMsg");
  try {
    const snap = await getDoc(doc(db, "settings", "university"));
    if (snap.exists() && snap.data().whatsappUrl) {
      const url = snap.data().whatsappUrl.trim();
      if (btn) {
        if (url) {
          btn.href = url;
          btn.classList.remove("hidden");
          unavail?.classList.add("hidden");
        } else {
          btn.classList.add("hidden");
          unavail?.classList.remove("hidden");
        }
      }
      if ($("whatsappChannelUrlInput") && url) {
        $("whatsappChannelUrlInput").value = url;
      }
    }
  } catch (ex) {
    console.warn("Could not fetch WhatsApp link:", ex);
  }
}

$("sendNotificationForm")?.addEventListener("submit", async e => {
  e.preventDefault();
  if (!isAdmin(auth.currentUser)) return;
  try {
    await addDoc(collection(db, "notifications"), {
      title: $("notifTitleInput").value.trim(),
      message: $("notifMessageInput").value.trim(),
      sender: "Admin",
      createdAt: serverTimestamp()
    });
    e.target.reset();
    await loadAdminNotifications();
    notice("Notification sent to students.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

document.addEventListener("click", async e => {
  const delNotif = e.target.closest("[data-delete-notif]");
  if (!delNotif || !isAdmin(auth.currentUser)) return;
  try {
    await deleteDoc(doc(db, "notifications", delNotif.dataset.deleteNotif));
    await loadAdminNotifications();
    notice("Notification deleted.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

$("whatsappSettingsForm")?.addEventListener("submit", async e => {
  e.preventDefault();
  if (!isAdmin(auth.currentUser)) return;
  try {
    const url = $("whatsappChannelUrlInput").value.trim();
    await setDoc(doc(db, "settings", "university"), { whatsappUrl: url, updatedAt: serverTimestamp() }, { merge: true });
    if ($("joinWhatsappBtn")) {
      $("joinWhatsappBtn").href = url;
      $("joinWhatsappBtn").classList.remove("hidden");
      $("whatsappUnavailableMsg")?.classList.add("hidden");
    }
    notice("WhatsApp Channel link saved.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

// Auth Event Listeners
$("showRegister").onclick = () => showForm("registerForm");
$("showLogin").onclick = () => showForm("loginForm");
$("forgotLink").onclick = () => showForm("forgotForm");
$("forgotBack").onclick = () => showForm("loginForm");
$("showPassword").onchange = e => ($("loginPassword").type = e.target.checked ? "text" : "password");

$("registerForm").addEventListener("submit", async e => {
  e.preventDefault();
  const name = $("regName").value.trim(), email = $("regEmail").value.trim().toLowerCase(), password = $("regPassword").value;
  if (password !== $("regConfirm").value) return notice("Passwords do not match.", true);
  try {
    const c = await createUserWithEmailAndPassword(auth, email, password);
    await setDoc(doc(db, "users", c.user.uid), { name, email, role: "student", status: "pending", createdAt: serverTimestamp() });
    await signOut(auth);
    e.target.reset();
    showForm("loginForm");
    notice("Registration submitted. Please wait for administrator approval.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  const submitButton = e.submitter || $("loginForm").querySelector('button[type="submit"]');
  if (submitButton?.disabled) return;
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Signing in…";
  }
  try {
    const email = $("loginEmail").value.trim().toLowerCase();
    const c = await signInWithEmailAndPassword(auth, email, $("loginPassword").value);
    recordLogin(c.user).catch(ex => console.warn("Login history could not be saved:", ex));
  } catch (ex) {
    notice(err(ex), true);
  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = "Sign In";
    }
  }
});

$("forgotForm").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    const email = $("forgotEmail").value.trim().toLowerCase();
    await sendPasswordResetEmail(auth, email);
    e.target.reset();
    showForm("loginForm");
    notice("Password-reset link sent. Check your inbox and spam folder.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

$("studentLogout").onclick = async () => {
  stopTrackPlayback();
  await signOut(auth);
  profile = null;
  showView("authView");
  showForm("loginForm");
};
$("adminLogout").onclick = $("studentLogout").onclick;

$("refreshAdmin").onclick = async () => {
  try {
    await renderAdmin(true);
    notice("Student list refreshed.");
  } catch (e) {
    notice(err(e), true);
  }
};

document.querySelectorAll(".status-tabs .tab").forEach(b => (b.onclick = async () => {
  selectedStudentStatus = b.dataset.status;
  document.querySelectorAll(".status-tabs .tab").forEach(x => x.classList.toggle("active", x === b));
  await renderAdmin(true);
}));

$("studentList").addEventListener("click", async e => {
  const b = e.target.closest("[data-review]");
  if (!b || !isAdmin(auth.currentUser)) return;
  try {
    await setDoc(doc(db, "users", b.dataset.review), { status: b.dataset.status, reviewedAt: serverTimestamp() }, { merge: true });
    await renderAdmin(true);
    notice(`Student ${b.dataset.status}.`);
  } catch (ex) {
    notice(err(ex), true);
  }
});

let editingStudent = null;
function closeStudentDialog() {
  $("studentManageDialog").close();
  editingStudent = null;
}
$("closeManageDialog").onclick = closeStudentDialog;

$("studentList").addEventListener("click", async e => {
  const info = e.target.closest("[data-student-info]");
  const edit = e.target.closest("[data-student-edit]");
  if (!isAdmin(auth.currentUser)) return;
  const uid = info?.dataset.studentInfo || edit?.dataset.studentEdit;
  if (!uid) return;
  const student = cachedStudents.find(x => x.uid === uid);
  if (!student) return notice("Student record not found. Refresh and try again.", true);

  if (info) {
    $("manageDialogTitle").textContent = "Student information";
    $("manageStudentName").value = student.name || "";
    $("manageStudentEmail").value = student.email || "";
    $("manageStudentStatus").value = student.status || "pending";
    $("manageStudentUid").textContent = "UID: " + student.uid;
    $("studentManageForm").querySelectorAll("input,select").forEach(x => (x.disabled = true));
    $("saveStudentDetails").classList.add("hidden");
    $("studentManageDialog").showModal();
  } else if (edit) {
    editingStudent = student;
    $("manageDialogTitle").textContent = "Edit student details";
    $("manageStudentName").value = student.name || "";
    $("manageStudentEmail").value = student.email || "";
    $("manageStudentStatus").value = student.status || "pending";
    $("manageStudentUid").textContent = "UID: " + student.uid;
    $("studentManageForm").querySelectorAll("input,select").forEach(x => (x.disabled = false));
    $("saveStudentDetails").classList.remove("hidden");
    $("studentManageDialog").showModal();
  }
});

$("studentList").addEventListener("click", async e => {
  const del = e.target.closest("[data-student-delete]");
  if (!del || !isAdmin(auth.currentUser)) return;
  const uid = del.dataset.studentDelete;
  const student = cachedStudents.find(x => x.uid === uid);
  if (!student) return notice("Student record not found. Refresh and try again.", true);
  const confirmed = confirm(`Delete the Firestore profile for ${student.name || student.email}? This also removes their presence and login-history records. Their Firebase Authentication sign-in account will remain; deleting another user's Auth account requires a paid-plan backend.`);
  if (!confirmed) return;
  try {
    const [presenceSnap, historySnap] = await Promise.all([
      getDocs(query(collection(db, "presence"), where("uid", "==", uid))),
      getDocs(query(collection(db, "loginHistory"), where("uid", "==", uid)))
    ]);
    const cleanup = [...presenceSnap.docs, ...historySnap.docs];
    for (const item of cleanup) await deleteDoc(item.ref);
    await deleteDoc(doc(db, "users", uid));
    await renderAdmin(true);
    notice("Student profile and associated activity records deleted. Authentication account remains.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

$("studentManageForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!editingStudent || !isAdmin(auth.currentUser)) return;
  const payload = {
    uid: editingStudent.uid,
    name: $("manageStudentName").value.trim(),
    email: $("manageStudentEmail").value.trim().toLowerCase(),
    status: $("manageStudentStatus").value
  };
  if (!payload.name) return notice("Enter a valid student name.", true);
  try {
    await setDoc(doc(db, "users", editingStudent.uid), { name: payload.name, status: payload.status }, { merge: true });
    closeStudentDialog();
    await renderAdmin(true);
    notice("Student details updated.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

$("addMaterialForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!isAdmin(auth.currentUser)) return;
  try {
    await addDoc(collection(db, "materials"), {
      title: $("materialTitle").value.trim(),
      semester: Number($("materialSemester").value),
      url: $("materialUrl").value.trim(),
      createdAt: serverTimestamp(),
      createdBy: auth.currentUser.uid
    });
    e.target.reset();
    await renderAdmin(true);
    notice("PDF added to the study library.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

document.addEventListener("click", async e => {
  const b = e.target.closest("[data-delete-material]");
  if (!b || !isAdmin(auth.currentUser)) return;
  if (!confirm("Delete this study material?")) return;
  try {
    await deleteDoc(doc(db, "materials", b.dataset.deleteMaterial));
    await renderAdmin(true);
    notice("Material deleted.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

// Change Password Form (Firebase Authentication)
$("changePasswordForm")?.addEventListener("submit", async e => {
  e.preventDefault();
  const p = $("newPassword").value;
  if (p !== $("confirmNewPassword").value) return notice("Passwords do not match.", true);
  try {
    await updatePassword(auth.currentUser, p);
    e.target.reset();
    notice("Password updated successfully.");
  } catch (ex) {
    notice(ex.code === "auth/requires-recent-login" ? "Please sign out and sign in again before changing your password." : err(ex), true);
  }
});

$("presenceTotalCard").onclick = () => showPresenceList("all");
$("presenceOnlineCard").onclick = () => showPresenceList("online");
$("presenceOfflineCard").onclick = () => showPresenceList("offline");
$("presenceDetailList").addEventListener("click", e => {
  const b = e.target.closest("[data-student-history]");
  if (b) showStudentHistory(b.dataset.studentHistory);
});
$("backToPresence").onclick = () => {
  $("studentHistoryPanel").classList.add("hidden");
  $("presenceDetail").classList.remove("hidden");
};
$("backToPresenceDashboard").onclick = () => {
  $("presenceDetail").classList.add("hidden");
  $("studentHistoryPanel").classList.add("hidden");
};

// =========================================================================
// 30-SONG STUDY SOUNDTRACK & FLOATING RECTANGULAR MUSIC PLAYER WITH SEEKING
// =========================================================================
const STUDY_SONGS = [
  { id: 1, name: "Built for More (Theme)", src: "assets/login-song.mpeg", cover: "assets/built-for-more-cover.jpeg" },
  ...Array.from({ length: 29 }, (_, idx) => {
    const num = idx + 2;
    return {
      id: num,
      name: `Study Focus Track ${num}`,
      src: `assets/song-${num}.mp3`,
      cover: "assets/built-for-more-cover.jpeg"
    };
  })
];

let currentSongIndex = 0;
let isSeekingAudio = false;
let playerBindingsInitialized = false;

function formatAudioTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

function updateTimelineDisplay() {
  const audio = $("studyAudio");
  const slider = $("fmpProgressSlider");
  const currentEl = $("fmpCurrentTime");
  const totalEl = $("fmpTotalDuration");
  if (!audio || !slider || !currentEl || !totalEl) return;

  const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
  const current = Number.isFinite(audio.currentTime) && audio.currentTime >= 0 ? audio.currentTime : 0;

  if (!isSeekingAudio) {
    slider.max = duration > 0 ? String(duration) : "100";
    slider.value = duration > 0 ? String(Math.min(current, duration)) : "0";
    currentEl.textContent = formatAudioTime(current);
  }
  totalEl.textContent = formatAudioTime(duration);
}

function showFloatingPlayer() {
  const player = $("floatingMusicPlayer");
  if (!player) return;
  if (!document.body.classList.contains("auth-mode")) {
    player.classList.remove("hidden");
  }
}

function hideFloatingPlayer() {
  const player = $("floatingMusicPlayer");
  if (!player) return;
  player.classList.add("hidden");
}

function syncMiniPlayerAcrossViews(activeViewId) {
  const player = $("floatingMusicPlayer");
  const audio = $("studyAudio");
  if (!player || !audio) return;

  if (activeViewId === "authView") {
    hideFloatingPlayer();
    return;
  }

  if (!audio.paused) {
    showFloatingPlayer();
  }
}

function updateMusicPlayerUI(isPlaying) {
  const song = STUDY_SONGS[currentSongIndex];
  if (!song) return;

  const formattedLabel = `${song.id}. ${song.name}`;

  if ($("fmpSongTitle")) $("fmpSongTitle").textContent = formattedLabel;
  if ($("fmpPlayPauseBtn")) $("fmpPlayPauseBtn").textContent = isPlaying ? "Ⅱ Pause" : "▶ Play";

  if ($("collectionCurrentTitle")) $("collectionCurrentTitle").textContent = formattedLabel;
  if ($("collectionCover")) $("collectionCover").src = song.cover;
  if ($("collectionPlaybackState")) {
    $("collectionPlaybackState").textContent = isPlaying ? "Playing now…" : "Paused";
  }

  if ($("musicStatus")) $("musicStatus").textContent = isPlaying ? "Playing" : "Paused";
  if ($("musicPlay")) $("musicPlay").textContent = isPlaying ? "Ⅱ Pause music" : "▶ Play music";

  updateTimelineDisplay();
  renderSongCollectionList();
}

function playTrackByIndex(index) {
  const audio = $("studyAudio");
  if (!audio) return;

  currentSongIndex = (index + STUDY_SONGS.length) % STUDY_SONGS.length;
  const song = STUDY_SONGS[currentSongIndex];

  isSeekingAudio = false;
  if ($("fmpProgressSlider")) {
    $("fmpProgressSlider").value = "0";
    $("fmpProgressSlider").max = "100";
  }
  if ($("fmpCurrentTime")) $("fmpCurrentTime").textContent = "0:00";
  if ($("fmpTotalDuration")) $("fmpTotalDuration").textContent = "0:00";

  audio.src = song.src;
  audio.load();
  audio.play()
    .then(() => {
      showFloatingPlayer();
      updateMusicPlayerUI(true);
    })
    .catch(() => {
      updateMusicPlayerUI(false);
      notice(`Audio could not play (${song.src}). Check the supplied audio file.`, true);
    });
}

function togglePlayPauseTrack() {
  const audio = $("studyAudio");
  if (!audio) return;

  if (audio.paused) {
    if (!audio.getAttribute("src")) {
      playTrackByIndex(currentSongIndex);
    } else {
      audio.play()
        .then(() => {
          showFloatingPlayer();
          updateMusicPlayerUI(true);
        })
        .catch(() => notice("Audio could not play. Check the supplied audio file.", true));
    }
  } else {
    audio.pause();
    updateMusicPlayerUI(false);
  }
}

function stopTrackPlayback() {
  const audio = $("studyAudio");
  if (!audio) return;

  isSeekingAudio = false;
  audio.pause();
  audio.currentTime = 0;

  if ($("fmpProgressSlider")) $("fmpProgressSlider").value = "0";
  if ($("fmpCurrentTime")) $("fmpCurrentTime").textContent = "0:00";

  updateMusicPlayerUI(false);

  if ($("collectionPlaybackState")) {
    $("collectionPlaybackState").textContent = "Select any song below to play";
  }
  if ($("musicStatus")) $("musicStatus").textContent = "Stopped";
  if ($("musicPlay")) $("musicPlay").textContent = "▶ Play music";
}

function closeAndStopFloatingPlayer() {
  stopTrackPlayback();
  hideFloatingPlayer();
}

function renderSongCollectionList() {
  const container = $("songListContainer");
  const audio = $("studyAudio");
  if (!container) return;

  container.innerHTML = STUDY_SONGS.map((s, idx) => {
    const isCurrentPlaying = idx === currentSongIndex && audio && !audio.paused;
    return `
      <div class="song-row ${isCurrentPlaying ? "active" : ""}" data-song-index="${idx}">
        <span><strong>${s.id}. ${safe(s.name)}</strong></span>
        <span class="blue-text small">${isCurrentPlaying ? "Playing" : "▶ Play"}</span>
      </div>`;
  }).join("");

  container.querySelectorAll(".song-row").forEach(row => {
    row.addEventListener("click", () => {
      playTrackByIndex(Number(row.dataset.songIndex));
    });
  });
}

// Reuse existing studyAudio element and bind single listeners cleanly
(function initAudioBindings() {
  if (playerBindingsInitialized) return;
  playerBindingsInitialized = true;

  const audio = $("studyAudio");
  const slider = $("fmpProgressSlider");
  if (!audio) return;

  if ($("musicPlay")) $("musicPlay").onclick = togglePlayPauseTrack;
  if ($("musicStop")) $("musicStop").onclick = stopTrackPlayback;
  if ($("collectionStopBtn")) $("collectionStopBtn").onclick = stopTrackPlayback;

  if ($("fmpPrevBtn")) $("fmpPrevBtn").onclick = () => playTrackByIndex(currentSongIndex - 1);
  if ($("fmpPlayPauseBtn")) $("fmpPlayPauseBtn").onclick = togglePlayPauseTrack;
  if ($("fmpNextBtn")) $("fmpNextBtn").onclick = () => playTrackByIndex(currentSongIndex + 1);
  if ($("fmpStopBtn")) $("fmpStopBtn").onclick = stopTrackPlayback;
  if ($("fmpCloseBtn")) $("fmpCloseBtn").onclick = closeAndStopFloatingPlayer;

  if (slider) {
    const beginSeek = () => {
      isSeekingAudio = true;
    };

    const previewSeek = () => {
      const targetTime = Number(slider.value);
      if ($("fmpCurrentTime") && Number.isFinite(targetTime)) {
        $("fmpCurrentTime").textContent = formatAudioTime(targetTime);
      }
    };

    const commitSeek = () => {
      const targetTime = Number(slider.value);
      if (Number.isFinite(audio.duration) && audio.duration > 0 && Number.isFinite(targetTime)) {
        audio.currentTime = Math.max(0, Math.min(targetTime, audio.duration));
      }
      isSeekingAudio = false;
      updateTimelineDisplay();
    };

    slider.addEventListener("pointerdown", beginSeek);
    slider.addEventListener("touchstart", beginSeek, { passive: true });
    slider.addEventListener("input", () => {
      isSeekingAudio = true;
      previewSeek();
    });
    slider.addEventListener("change", commitSeek);
    slider.addEventListener("pointerup", commitSeek);
    slider.addEventListener("touchend", commitSeek);
  }

  audio.addEventListener("loadedmetadata", updateTimelineDisplay);
  audio.addEventListener("durationchange", updateTimelineDisplay);
  audio.addEventListener("timeupdate", updateTimelineDisplay);

  audio.addEventListener("play", () => {
    showFloatingPlayer();
    updateMusicPlayerUI(true);
  });

  audio.addEventListener("pause", () => {
    updateMusicPlayerUI(false);
  });

  audio.addEventListener("ended", () => {
    playTrackByIndex(currentSongIndex + 1);
  });

  renderSongCollectionList();
})();

// ---------------- Ask the Admin: real-time student/admin messaging (Full-Screen) ----------------
let chatUnsubMessages = null, chatUnsubConversations = null, chatUnsubUnread = null, activeChatUid = null;
let chatIsOpen = false;
let adminChatViewMode = "list"; // "list" | "conversation"

function updateHeaderUnreadBadge(count) {
  const badge = $("headerUnreadBadge");
  if (!badge) return;
  if (count > 0) {
    badge.textContent = count > 99 ? "99+" : String(count);
    badge.classList.remove("hidden");
  } else {
    badge.textContent = "";
    badge.classList.add("hidden");
  }
}

function ensureChatUI() {
  if (document.getElementById("chatPanel")) return;
  document.body.insertAdjacentHTML("beforeend", `
  <section id="chatPanel" class="chat-panel hidden" role="dialog" aria-modal="true" aria-label="Messages">
   <header class="chat-header">
     <div class="chat-header-left">
       <button id="chatBackBtn" class="chat-back-btn" type="button" aria-label="Back to Home">← Back to Home</button>
       <div class="chat-header-titles">
         <strong id="chatHeading">Ask the Admin</strong>
         <small id="chatSubheading">Send a message</small>
       </div>
     </div>
     <div class="chat-header-actions">
       <button id="chatMenuBtn" type="button" aria-label="Chat options">⋮</button>
     </div>
   </header>
   <div id="chatHeaderMenu" class="chat-header-menu hidden"><button type="button" data-chat-action="clear">Clear chat for me</button></div>
   <div class="chat-body-shell">
     <div id="chatConversationList" class="chat-conversation-list hidden"></div>
     <div id="chatMessages" class="chat-messages"><p class="chat-empty">Loading messages…</p></div>
     <form id="chatComposer" class="chat-composer"><textarea id="chatInput" rows="2" maxlength="2000" placeholder="Write your message…" required></textarea><button id="chatSend" type="submit">Send</button></form>
     <p id="chatNote" class="chat-note">Note: Admin will see your message only when they open the app. Please don't worry if you don't receive an immediate reply. Thank you for your patience!</p>
   </div>
  </section>`);

  $("chatBackBtn").onclick = () => {
    if (isAdmin(auth.currentUser) && adminChatViewMode === "conversation") {
      showAdminStudentListScreen();
      return;
    }
    toggleChat(false);
  };
  $("chatMenuBtn").onclick = () => $("chatHeaderMenu").classList.toggle("hidden");
  $("chatHeaderMenu").addEventListener("click", async e => {
    const action = e.target.closest("[data-chat-action]")?.dataset.chatAction;
    $("chatHeaderMenu").classList.add("hidden");
    if (action === "clear") await clearChatForMe();
  });
  $("chatComposer").addEventListener("submit", sendChatMessage);

  const messageBox = $("chatMessages");
  let pressTimer = null, pressStart = null;
  const cancelPress = () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } };
  messageBox.addEventListener("pointerdown", e => {
    const bubble = e.target.closest("[data-message-id]");
    if (!bubble) return;
    cancelPress();
    pressStart = { x: e.clientX, y: e.clientY };
    pressTimer = setTimeout(() => {
      pressTimer = null;
      showMessageMenu(bubble.dataset.messageId, bubble.dataset.senderUid, bubble.dataset.messageText, e.clientX, e.clientY);
    }, 550);
  });
  messageBox.addEventListener("pointermove", e => {
    if (pressStart && Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y) > 12) cancelPress();
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach(type => messageBox.addEventListener(type, cancelPress));
  messageBox.addEventListener("contextmenu", e => {
    const bubble = e.target.closest("[data-message-id]");
    if (!bubble) return;
    e.preventDefault();
    showMessageMenu(bubble.dataset.messageId, bubble.dataset.senderUid, bubble.dataset.messageText, e.clientX, e.clientY);
  });
  document.addEventListener("click", e => {
    if (!e.target.closest("#chatActionMenu")) closeMessageMenu();
    if (!e.target.closest("#chatHeaderMenu") && !e.target.closest("#chatMenuBtn")) $("chatHeaderMenu")?.classList.add("hidden");
  });
}

function toggleChat(open) {
  ensureChatUI();
  chatIsOpen = open;
  $("chatPanel")?.classList.toggle("hidden", !open);
  document.body.classList.toggle("chat-open", open);
  $("chatHeaderMenu")?.classList.add("hidden");
  closeMessageMenu();

  if (open && auth.currentUser) {
    if (isAdmin(auth.currentUser)) {
      showAdminStudentListScreen();
      loadAdminConversations();
    } else {
      $("chatBackBtn").textContent = "← Back to Home";
      $("chatMenuBtn")?.classList.remove("hidden");
      openStudentChat();
    }
  }
}

function stopChatListeners() {
  if (chatUnsubMessages) { chatUnsubMessages(); chatUnsubMessages = null; }
  if (chatUnsubConversations) { chatUnsubConversations(); chatUnsubConversations = null; }
  if (chatUnsubUnread) { chatUnsubUnread(); chatUnsubUnread = null; }
  activeChatUid = null;
  adminChatViewMode = "list";
  updateHeaderUnreadBadge(0);
}

function openStudentChat() {
  if (!auth.currentUser) return;
  if (chatUnsubMessages) { chatUnsubMessages(); chatUnsubMessages = null; }
  $("chatBackBtn").textContent = "← Back to Home";
  $("chatMenuBtn")?.classList.remove("hidden");
  $("chatHeading").textContent = "Ask the Admin";
  $("chatSubheading").textContent = "Private conversation with the administrator";
  $("chatConversationList").classList.add("hidden");
  $("chatMessages").classList.remove("hidden");
  $("chatComposer").classList.remove("hidden");
  $("chatNote").classList.remove("hidden");
  const uid = auth.currentUser.uid;
  activeChatUid = uid;
  const q = query(collection(db, "conversations", uid, "messages"), orderBy("createdAt", "asc"), limit(200));
  chatUnsubMessages = onSnapshot(q, snap => {
    const msgs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    drawChatMessages(msgs, false);

    let unreadCount = 0;
    snap.docs.forEach(d => {
      const m = d.data();
      if (m.senderRole === "admin" && !m.readByStudent) {
        if (chatIsOpen) {
          updateDoc(d.ref, { readByStudent: true }).catch(console.warn);
        } else {
          unreadCount++;
        }
      }
    });
    updateHeaderUnreadBadge(unreadCount);
  }, e => {
    $("chatMessages").innerHTML = `<p class="chat-empty">${safe(err(e))}</p>`;
  });
}

function showAdminStudentListScreen() {
  if (chatUnsubMessages) { chatUnsubMessages(); chatUnsubMessages = null; }
  activeChatUid = null;
  adminChatViewMode = "list";
  $("chatBackBtn").textContent = "← Back to Home";
  $("chatMenuBtn")?.classList.add("hidden");
  $("chatHeading").textContent = "Student Messages";
  $("chatSubheading").textContent = "Select a student to open private chat";
  $("chatConversationList").classList.remove("hidden");
  $("chatMessages").classList.add("hidden");
  $("chatComposer").classList.add("hidden");
  $("chatNote").classList.add("hidden");
}

function loadAdminConversations() {
  if (!isAdmin(auth.currentUser)) return;
  if (chatUnsubConversations) chatUnsubConversations();

  const q = query(collection(db, "conversations"), orderBy("updatedAt", "desc"), limit(200));
  chatUnsubConversations = onSnapshot(q, snap => {
    const convMap = new Map(snap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));

    const mergedMap = new Map();
    cachedStudents.forEach(s => {
      const conv = convMap.get(s.uid);
      mergedMap.set(s.uid, {
        uid: s.uid,
        studentName: conv?.studentName || s.name || s.email || "Student",
        studentEmail: conv?.studentEmail || s.email || "",
        lastMessage: conv?.lastMessage || "No messages yet",
        lastSenderRole: conv?.lastSenderRole || "",
        updatedAtMs: conv?.updatedAt?.toMillis?.() || 0,
        hasUnread: conv?.lastSenderRole === "student" && conv?.unreadByAdmin === true
      });
    });

    convMap.forEach((conv, uid) => {
      if (!mergedMap.has(uid)) {
        mergedMap.set(uid, {
          uid,
          studentName: conv.studentName || conv.studentEmail || "Student",
          studentEmail: conv.studentEmail || "",
          lastMessage: conv.lastMessage || "No messages yet",
          lastSenderRole: conv.lastSenderRole || "",
          updatedAtMs: conv.updatedAt?.toMillis?.() || 0,
          hasUnread: conv.lastSenderRole === "student" && conv.unreadByAdmin === true
        });
      }
    });

    const rows = Array.from(mergedMap.values()).sort((a, b) => {
      if (b.updatedAtMs !== a.updatedAtMs) return b.updatedAtMs - a.updatedAtMs;
      return a.studentName.localeCompare(b.studentName);
    });

    const unreadChatsCount = rows.filter(r => r.hasUnread).length;
    updateHeaderUnreadBadge(unreadChatsCount);

    $("chatConversationList").innerHTML = rows.length
      ? rows.map(c => `
          <button type="button" class="chat-conversation ${activeChatUid === c.uid ? "active" : ""}" data-chat-uid="${safe(c.uid)}" data-chat-name="${safe(c.studentName)}">
            <div class="chat-conv-main">
              <strong>${safe(c.studentName)}</strong>
              <small>${safe(c.lastMessage)}</small>
            </div>
            <div class="chat-conv-meta">
              ${c.hasUnread ? `<span class="chat-conv-unread" title="Unread message">New</span>` : ""}
              <span class="chat-conv-arrow" aria-hidden="true">›</span>
            </div>
          </button>`).join("")
      : '<p class="chat-empty">No students available yet.</p>';
  }, e => {
    $("chatConversationList").innerHTML = `<p class="chat-empty">${safe(err(e))}</p>`;
  });

  $("chatConversationList").onclick = e => {
    const b = e.target.closest("[data-chat-uid]");
    if (!b) return;
    openAdminConversation(b.dataset.chatUid, b.dataset.chatName || b.querySelector("strong")?.textContent || "Student");
  };
}

function openAdminConversation(uid, name) {
  if (!isAdmin(auth.currentUser)) return;
  if (chatUnsubMessages) { chatUnsubMessages(); chatUnsubMessages = null; }
  activeChatUid = uid;
  adminChatViewMode = "conversation";

  $("chatBackBtn").textContent = "← Students";
  $("chatMenuBtn")?.classList.remove("hidden");
  $("chatHeading").textContent = name;
  $("chatSubheading").textContent = "Private conversation with student";
  $("chatConversationList").classList.add("hidden");
  $("chatMessages").classList.remove("hidden");
  $("chatComposer").classList.remove("hidden");
  $("chatNote").classList.add("hidden");

  setDoc(doc(db, "conversations", uid), { unreadByAdmin: false }, { merge: true }).catch(console.warn);

  const q = query(collection(db, "conversations", uid, "messages"), orderBy("createdAt", "asc"), limit(200));
  chatUnsubMessages = onSnapshot(q, snap => {
    const msgs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    drawChatMessages(msgs, true);
    snap.docs.forEach(d => {
      const m = d.data();
      if (m.senderRole === "student" && !m.readByAdmin && chatIsOpen && adminChatViewMode === "conversation") {
        updateDoc(d.ref, { readByAdmin: true }).catch(console.warn);
      }
    });
  }, e => {
    $("chatMessages").innerHTML = `<p class="chat-empty">${safe(err(e))}</p>`;
  });
}

function drawChatMessages(msgs, admin) {
  const box = $("chatMessages"), currentUid = auth.currentUser?.uid;
  const visible = msgs.filter(m => !Array.isArray(m.hiddenFor) || !m.hiddenFor.includes(currentUid));
  box.innerHTML = visible.length
    ? visible.map(m => {
        const mine = admin ? m.senderRole === "admin" : m.senderRole === "student";
        const time = m.createdAt?.toDate?.().toLocaleString?.() || "";
        const ticks = admin
          ? (m.senderRole === "admin"
              ? (m.readByStudent ? "<span class='chat-ticks read'>✓✓</span>" : "<span class='chat-ticks'>✓</span>")
              : (m.readByAdmin ? "<span class='chat-ticks read'>✓✓</span>" : ""))
          : "";
        const blueDeleted = admin && m.studentDeletedForMe;
        const edited = m.editedAt ? " · edited" : "";
        return `<article class="chat-bubble ${mine ? "mine" : "theirs"} ${blueDeleted ? "student-deleted-blue" : ""}" data-message-id="${safe(m.id)}" data-sender-uid="${safe(m.senderUid)}" data-message-text="${safe(m.text)}"><div>${safe(m.text)}</div><small>${safe(time)}${edited} ${ticks}</small></article>`;
      }).join("")
    : '<p class="chat-empty">No messages yet. Start the conversation below.</p>';
  box.scrollTop = box.scrollHeight;
}

function closeMessageMenu() {
  const menu = document.getElementById("chatActionMenu");
  if (menu) menu.remove();
}

function showMessageMenu(messageId, senderUid, messageText, x, y) {
  closeMessageMenu();
  const admin = isAdmin(auth.currentUser), own = senderUid === auth.currentUser?.uid;
  const menu = document.createElement("div");
  menu.id = "chatActionMenu";
  menu.className = "chat-action-menu";
  const options = [];
  options.push(`<button type="button" data-message-action="hide">Delete for me</button>`);
  if (admin) {
    options.push(`<button type="button" data-message-action="everyone" class="menu-danger">Delete for everyone</button>`);
    options.push(`<button type="button" data-message-action="edit">Edit message</button>`);
  } else if (own) {
    options.push(`<button type="button" data-message-action="edit">Edit message</button>`);
  }
  menu.innerHTML = options.join("");
  document.body.appendChild(menu);
  const left = Math.max(8, Math.min(x, window.innerWidth - 190));
  const top = Math.max(8, Math.min(y, window.innerHeight - menu.offsetHeight - 8));
  menu.style.left = left + "px";
  menu.style.top = top + "px";
  menu.addEventListener("click", async e => {
    const action = e.target.closest("[data-message-action]")?.dataset.messageAction;
    if (!action) return;
    closeMessageMenu();
    const uid = activeChatUid;
    const ref = doc(db, "conversations", uid, "messages", messageId);
    try {
      if (action === "hide") {
        const patch = { hiddenFor: arrayUnion(auth.currentUser.uid) };
        if (!admin) patch.studentDeletedForMe = true;
        await updateDoc(ref, patch);
      } else if (action === "everyone" && admin) {
        if (confirm("Delete this message for everyone?")) await deleteDoc(ref);
      } else if (action === "edit" && (admin || own)) {
        const next = prompt("Edit message:", messageText);
        if (next === null) return;
        const value = next.trim();
        if (!value) return notice("Message cannot be empty.", true);
        if (value.length > 2000) return notice("Message must be 2000 characters or fewer.", true);
        await updateDoc(ref, { text: value, editedAt: serverTimestamp() });
      }
    } catch (ex) {
      notice("Message action failed: " + err(ex), true);
    }
  });
}

async function clearChatForMe() {
  const user = auth.currentUser, uid = isAdmin(user) ? activeChatUid : user?.uid;
  if (!user || !uid) return notice("Choose a student conversation first.", true);
  if (!confirm("Clear this entire chat only for you? The other person will still see their messages.")) return;
  try {
    const snap = await getDocs(query(collection(db, "conversations", uid, "messages"), orderBy("createdAt", "asc")));
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 20) {
      const batch = docs.slice(i, i + 20).map(d => {
        const patch = { hiddenFor: arrayUnion(user.uid) };
        if (!isAdmin(user)) patch.studentDeletedForMe = true;
        return updateDoc(d.ref, patch);
      });
      await Promise.all(batch);
    }
    notice("Chat cleared for you.");
  } catch (ex) {
    notice("Chat could not be cleared: " + err(ex), true);
  }
}

async function sendChatMessage(e) {
  e.preventDefault();
  const user = auth.currentUser, textValue = $("chatInput").value.trim();
  if (!user || !textValue || textValue.length > 2000) return;
  const admin = isAdmin(user), uid = admin ? activeChatUid : user.uid;
  if (!uid) {
    notice("Choose a student conversation first.", true);
    return;
  }
  const btn = $("chatSend");
  btn.disabled = true;
  btn.textContent = "Sending…";
  try {
    let student = admin ? cachedStudents.find(s => s.uid === uid) : profile;
    if (!student && admin) student = await getProfile(uid);
    const msgRef = collection(db, "conversations", uid, "messages");
    await addDoc(msgRef, {
      text: textValue,
      senderUid: user.uid,
      senderRole: admin ? "admin" : "student",
      createdAt: serverTimestamp(),
      readByAdmin: false,
      readByStudent: false
    });
    await setDoc(doc(db, "conversations", uid), {
      studentUid: uid,
      studentName: student?.name || "Student",
      studentEmail: student?.email || "",
      lastMessage: textValue,
      lastSenderRole: admin ? "admin" : "student",
      unreadByAdmin: !admin,
      updatedAt: serverTimestamp()
    }, { merge: true });
    $("chatInput").value = "";
  } catch (ex) {
    notice("Message could not be sent: " + err(ex), true);
  } finally {
    btn.disabled = false;
    btn.textContent = "Send";
  }
}

function setupChatForUser(user) {
  ensureChatUI();
  stopChatListeners();
  if (!user) {
    toggleChat(false);
    return;
  }
  if (isAdmin(user)) {
    $("chatNote").classList.add("hidden");
    loadAdminConversations();
  } else {
    openStudentChat();
    $("chatNote").classList.remove("hidden");
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && auth.currentUser && !isAdmin(auth.currentUser) && chatIsOpen) openStudentChat();
});

onAuthStateChanged(auth, async user => {
  if (!user) {
    closeAndStopFloatingPlayer();
    setupChatForUser(null);
    stopPresence();
    if (presenceRefreshTimer) {
      clearInterval(presenceRefreshTimer);
      presenceRefreshTimer = null;
    }
    showView("authView");
    showForm("loginForm");
    return;
  }
  try {
    if (isAdmin(user)) {
      stopPresence();
      await renderAdmin(false);
      setupChatForUser(user);
      if (presenceRefreshTimer) clearInterval(presenceRefreshTimer);
      presenceRefreshTimer = setInterval(() => renderAdmin(true).catch(console.warn), 60000);
      return;
    }
    setupChatForUser(user);
    if (presenceRefreshTimer) {
      clearInterval(presenceRefreshTimer);
      presenceRefreshTimer = null;
    }
    const p = await getProfile(user.uid);
    if (!p || p.role !== "student" || p.status !== "approved") {
      await signOut(auth);
      showView("authView");
      showForm("loginForm");
      notice(p?.status === "pending" ? "Your registration is awaiting administrator approval." : "Account profile not found. Contact the administrator.", true);
      return;
    }
    startPresence(user, p);
    await renderStudent(p);
  } catch (ex) {
    await signOut(auth);
    showView("authView");
    showForm("loginForm");
    notice(err(ex), true);
  }
});
