import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updatePassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

// Replace with your Firebase project's configuration
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

const ADMIN_EMAIL = "niranjannk1119@gmail.com";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// DOM Helpers
const $ = (id) => document.getElementById(id);

const noticeEl = $("notice");
const authView = $("authView");
const studentView = $("studentView");
const adminView = $("adminView");
const musicCollectionView = $("musicCollectionView");
const resultsPageView = $("resultsPageView");
const notificationsView = $("notificationsView");
const passwordSettingsView = $("passwordSettingsView");

const headerMenuBtn = $("headerMenuBtn");
const headerMenuBackdrop = $("headerMenuBackdrop");
const headerMenuDropdown = $("headerMenuDropdown");

function showNotice(msg, type = "info") {
  if (!noticeEl) return;
  noticeEl.textContent = msg;
  noticeEl.className = `notice show ${type}`;
  clearTimeout(showNotice._timer);
  showNotice._timer = setTimeout(() => {
    noticeEl.classList.remove("show");
  }, 4500);
}

// Hamburger Menu Controls
function openHeaderMenu() {
  headerMenuBackdrop?.classList.remove("hidden");
  headerMenuDropdown?.classList.remove("hidden");
}

function closeHeaderMenu() {
  headerMenuBackdrop?.classList.add("hidden");
  headerMenuDropdown?.classList.add("hidden");
}

headerMenuBtn?.addEventListener("click", () => {
  const isHidden = headerMenuDropdown?.classList.contains("hidden");
  if (isHidden) openHeaderMenu();
  else closeHeaderMenu();
});

headerMenuBackdrop?.addEventListener("click", closeHeaderMenu);

function hideAllStudentSubViews() {
  studentView?.classList.add("hidden");
  musicCollectionView?.classList.add("hidden");
  resultsPageView?.classList.add("hidden");
  notificationsView?.classList.add("hidden");
  passwordSettingsView?.classList.add("hidden");
}

function showStudentHome() {
  closeHeaderMenu();
  hideAllStudentSubViews();
  studentView?.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// Hamburger Menu Options: Home Page, Music Section, Exam Results, Change Password, Sign Out
$("menuHomeOption")?.addEventListener("click", showStudentHome);

$("menuMusicOption")?.addEventListener("click", () => {
  closeHeaderMenu();
  hideAllStudentSubViews();
  musicCollectionView?.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
});

$("menuResultsOption")?.addEventListener("click", () => {
  closeHeaderMenu();
  hideAllStudentSubViews();
  resultsPageView?.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
});

$("menuPasswordOption")?.addEventListener("click", () => {
  closeHeaderMenu();
  hideAllStudentSubViews();
  passwordSettingsView?.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
});

$("menuSignOutOption")?.addEventListener("click", async () => {
  closeHeaderMenu();
  await handleSignOut();
});

// Header Bell Icon & Back Buttons
$("headerNotifBtn")?.addEventListener("click", async () => {
  closeHeaderMenu();
  hideAllStudentSubViews();
  notificationsView?.classList.remove("hidden");
  await loadStudentNotifications();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

$("closeMusicSectionBtn")?.addEventListener("click", showStudentHome);
$("closeResultsSectionBtn")?.addEventListener("click", showStudentHome);
$("closeNotificationsBtn")?.addEventListener("click", showStudentHome);
$("closePasswordSectionBtn")?.addEventListener("click", showStudentHome);

// Auth Form Switching
$("showRegister")?.addEventListener("click", () => {
  $("loginForm").classList.add("hidden");
  $("forgotForm").classList.add("hidden");
  $("registerForm").classList.remove("hidden");
  $("authTitle").textContent = "Create Student Account";
  $("authDescription").textContent = "Register with your details to request portal access.";
});

$("showLogin")?.addEventListener("click", () => {
  $("registerForm").classList.add("hidden");
  $("forgotForm").classList.add("hidden");
  $("loginForm").classList.remove("hidden");
  $("authTitle").textContent = "Student Login";
  $("authDescription").textContent = "Sign in using your registered email address and password.";
});

$("forgotLink")?.addEventListener("click", () => {
  $("loginForm").classList.add("hidden");
  $("registerForm").classList.add("hidden");
  $("forgotForm").classList.remove("hidden");
  $("authTitle").textContent = "Reset Password";
  $("authDescription").textContent = "Recover access to your student account.";
});

$("forgotBack")?.addEventListener("click", () => {
  $("forgotForm").classList.add("hidden");
  $("loginForm").classList.remove("hidden");
  $("authTitle").textContent = "Student Login";
  $("authDescription").textContent = "Sign in using your registered email address and password.";
});

$("showPassword")?.addEventListener("change", (e) => {
  $("loginPassword").type = e.target.checked ? "text" : "password";
});

// Login, Register, Password Reset, and Firebase Change Password
$("loginForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("loginEmail").value.trim();
  const password = $("loginPassword").value;
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    showNotice(err.message || "Unable to sign in. Check your credentials.", "error");
  }
});

$("registerForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("regName").value.trim();
  const email = $("regEmail").value.trim();
  const pass = $("regPassword").value;
  const confirm = $("regConfirm").value;

  if (pass !== confirm) {
    showNotice("Passwords do not match.", "error");
    return;
  }

  try {
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    await setDoc(doc(db, "users", cred.user.uid), {
      uid: cred.user.uid,
      name,
      email,
      status: email.toLowerCase() === ADMIN_EMAIL ? "approved" : "pending",
      createdAt: serverTimestamp()
    });
    showNotice("Account created! Waiting for administrator approval.", "success");
  } catch (err) {
    showNotice(err.message || "Registration failed.", "error");
  }
});

$("forgotForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("forgotEmail").value.trim();
  try {
    await sendPasswordResetEmail(auth, email);
    showNotice("Password reset email sent. Check your inbox.", "success");
  } catch (err) {
    showNotice(err.message || "Failed to send recovery email.", "error");
  }
});

$("changePasswordForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const newPwd = $("newPassword").value;
  const confirmPwd = $("confirmNewPassword").value;

  if (newPwd.length < 8) {
    showNotice("Password must be at least 8 characters long.", "error");
    return;
  }
  if (newPwd !== confirmPwd) {
    showNotice("New password and confirm password do not match.", "error");
    return;
  }
  if (!auth.currentUser) {
    showNotice("No active session found. Please sign in again.", "error");
    return;
  }

  try {
    await updatePassword(auth.currentUser, newPwd);
    $("changePasswordForm").reset();
    showNotice("Password updated successfully!", "success");
  } catch (err) {
    if (err.code === "auth/requires-recent-login") {
      showNotice("For security, please sign out and sign in again before changing your password.", "error");
    } else {
      showNotice(err.message || "Could not update password.", "error");
    }
  }
});

async function handleSignOut() {
  try {
    await signOut(auth);
    showNotice("Signed out successfully.", "info");
  } catch (err) {
    showNotice(err.message || "Error signing out.", "error");
  }
}

$("studentLogout")?.addEventListener("click", handleSignOut);
$("adminLogout")?.addEventListener("click", handleSignOut);

// Study Library Rendering
let activeStudentSemester = "1";
let allMaterials = [];

function renderSemesterTabs(containerId, activeSem, onSelect) {
  const container = $(containerId);
  if (!container) return;
  container.innerHTML = "";
  for (let s = 1; s <= 6; s++) {
    const sem = String(s);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `semester-tab ${sem === activeSem ? "active" : ""}`;
    btn.textContent = `Sem ${sem}`;
    btn.addEventListener("click", () => onSelect(sem));
    container.appendChild(btn);
  }
}

function renderStudentMaterials(status) {
  const grid = $("studentMaterials");
  if (!grid) return;

  if (status !== "approved") {
    grid.innerHTML = `<p class="muted">Your account is currently <strong>${status}</strong>. Study materials unlock once approved by the administrator.</p>`;
    return;
  }

  const filtered = allMaterials.filter((m) => String(m.semester) === activeStudentSemester);
  if (!filtered.length) {
    grid.innerHTML = `<p class="muted">No study notes uploaded for Semester ${activeStudentSemester} yet.</p>`;
    return;
  }

  grid.innerHTML = filtered
    .map(
      (m) => `
      <div class="material-item">
        <div>
          <span class="eyebrow blue-text">SEMESTER ${m.semester}</span>
          <h4>${m.title}</h4>
        </div>
        <a class="primary" href="${m.url}" target="_blank" rel="noopener noreferrer">Open PDF ↗</a>
      </div>`
    )
    .join("");
}

async function loadMaterials(userStatus = "approved") {
  try {
    const snap = await getDocs(collection(db, "materials"));
    allMaterials = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch {
    allMaterials = [];
  }
  renderSemesterTabs("studentSemesterTabs", activeStudentSemester, (sem) => {
    activeStudentSemester = sem;
    loadMaterials(userStatus);
  });
  renderStudentMaterials(userStatus);
}

// Notifications Loader
async function loadStudentNotifications() {
  const listEl = $("studentNotificationsList");
  if (!listEl) return;
  try {
    const q = query(collection(db, "notifications"), orderBy("createdAt", "desc"), limit(25));
    const snap = await getDocs(q);
    if (snap.empty) {
      listEl.innerHTML = `<p class="muted">No notifications from Admin yet.</p>`;
      return;
    }
    listEl.innerHTML = snap.docs
      .map((d) => {
        const item = d.data();
        return `
        <div class="list-item">
          <div>
            <span class="eyebrow blue-text">FROM ADMIN</span>
            <h4>${item.title || "Announcement"}</h4>
            <p class="muted">${item.message || ""}</p>
          </div>
        </div>`;
      })
      .join("");
  } catch {
    listEl.innerHTML = `<p class="muted">Unable to load notifications right now.</p>`;
  }
}

// Auth State Observer
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    document.body.classList.add("auth-mode");
    authView?.classList.remove("hidden");
    adminView?.classList.add("hidden");
    hideAllStudentSubViews();
    return;
  }

  document.body.classList.remove("auth-mode");
  authView?.classList.add("hidden");

  if (user.email?.toLowerCase() === ADMIN_EMAIL) {
    hideAllStudentSubViews();
    adminView?.classList.remove("hidden");
    if ($("adminEmail")) $("adminEmail").textContent = user.email;
    return;
  }

  adminView?.classList.add("hidden");
  showStudentHome();

  let profile = { name: user.displayName || "Student", email: user.email, status: "pending" };
  try {
    const userDoc = await getDoc(doc(db, "users", user.uid));
    if (userDoc.exists()) {
      profile = { ...profile, ...userDoc.data() };
    }
  } catch {
    // Fallback to default profile
  }

  if ($("studentWelcome")) $("studentWelcome").textContent = profile.name || "Student account";
  if ($("studentEmail")) $("studentEmail").textContent = profile.email || user.email || "";

  const statusEl = $("studentStatus");
  if (statusEl) {
    const st = (profile.status || "pending").toLowerCase();
    statusEl.className = `status ${st}`;
    statusEl.textContent =
      st === "approved" ? "Approved" : st === "rejected" ? "Rejected" : "Pending approval";
  }

  await loadMaterials(profile.status || "pending");
});
