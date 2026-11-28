import { initializeApp } from "[https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js](https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js)";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  sendPasswordResetEmail, signOut, onAuthStateChanged, updatePassword
} from "[https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js](https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js)";
import {
  getFirestore, doc, setDoc, getDoc, collection, query, getDocs,
  addDoc, serverTimestamp, orderBy, limit, deleteDoc, where, onSnapshot, updateDoc, arrayUnion
} from "[https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js](https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js)";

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
const DEFAULT_BNU_WHATSAPP_URL = "[https://whatsapp.com/channel/0029Vb6YUcMId7nE9YgS7v2z](https://whatsapp.com/channel/0029Vb6YUcMId7nE9YgS7v2z)";
const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
let profile = null, selectedStudentStatus = "pending", studentSemester = "All", adminSemester = "All";
let presenceTimer = null, presenceRefreshTimer = null, cachedStudents = [];
const ONLINE_WINDOW_MS = 90 * 1000;

// 30-song study soundtrack collection with working audio playback
const STUDY_PLAYLIST = [
  { id: 1, title: "Built for More (Theme)", artist: "Niru Study Notes", cover: "assets/built-for-more-cover.jpeg", src: "assets/login-song.mpeg", chords: [[261.63, 329.63, 392.00], [220.00, 261.63, 329.63], [174.61, 220.00, 261.63], [196.00, 246.94, 293.66]] },
  { id: 2, title: "Morning Sunrise Focus", artist: "Calm Instrumental", cover: "assets/nature-sunrise-background.png", src: "assets/song-2.mp3", chords: [[293.66, 369.99, 440.00], [246.94, 293.66, 369.99], [196.00, 246.94, 293.66], [220.00, 277.18, 329.63]] },
  { id: 3, title: "Deep Concentration Flow", artist: "Study Ambience", cover: "assets/student-dashboard-background.png", src: "assets/song-3.mp3", chords: [[220.00, 261.63, 329.63], [174.61, 220.00, 261.63], [261.63, 329.63, 392.00], [196.00, 246.94, 293.66]] },
  { id: 4, title: "B.Sc. PCM Revision Beats", artist: "Lo-Fi Study", cover: "assets/built-for-more-cover.jpeg", src: "assets/song-4.mp3", chords: [[174.61, 220.00, 261.63, 329.63], [164.81, 196.00, 246.94, 293.66], [146.83, 174.61, 220.00, 261.63], [130.81, 164.81, 196.00, 246.94]] },
  { id: 5, title: "Peaceful Valley Rain", artist: "Nature Soundscape", cover: "assets/nature-sunrise-background.png", src: "assets/song-5.mp3", chords: [[196.00, 246.94, 293.66], [164.81, 196.00, 246.94], [130.81, 164.81, 196.00], [146.83, 185.00, 220.00]] },
  { id: 6, title: "Calm Piano Reflections", artist: "Soft Piano", cover: "assets/student-dashboard-background.png", src: "assets/song-6.mp3", chords: [[261.63, 329.63, 392.00, 493.88], [220.00, 261.63, 329.63, 392.00], [174.61, 220.00, 261.63, 329.63], [196.00, 246.94, 293.66, 349.23]] },
  { id: 7, title: "Evening Exam Prep", artist: "Ambient Chill", cover: "assets/built-for-more-cover.jpeg", src: "assets/song-7.mp3", chords: [[246.94, 293.66, 369.99], [196.00, 246.94, 293.66], [293.66, 369.99, 440.00], [220.00, 277.18, 329.63]] },
  { id: 8, title: "Quiet Mind Meditation", artist: "Zen Waves", cover: "assets/nature-sunrise-background.png", src: "assets/song-8.mp3", chords: [[130.81, 196.00, 261.63], [146.83, 220.00, 293.66], [164.81, 246.94, 329.63], [130.81, 196.00, 261.63]] },
  { id: 9, title: "Late Night Problem Solving", artist: "Focus Beats", cover: "assets/student-dashboard-background.png", src: "assets/song-9.mp3", chords: [[220.00, 261.63, 329.63], [196.00, 246.94, 293.66], [174.61, 220.00, 261.63], [164.81, 207.65, 246.94]] },
  { id: 10, title: "Confidence & Growth", artist: "Niru Study Notes", cover: "assets/built-for-more-cover.jpeg", src: "assets/song-10.mp3", chords: [[261.63, 329.63, 392.00], [196.00, 246.94, 293.66], [220.00, 261.63, 329.63], [174.61, 220.00, 261.63]] },
  { id: 11, title: "Organic Chemistry Focus", artist: "Alpha Waves", cover: "assets/nature-sunrise-background.png", src: "assets/song-11.mp3", chords: [[293.66, 349.23, 440.00], [220.00, 261.63, 329.63], [233.08, 293.66, 349.23], [261.63, 329.63, 392.00]] },
  { id: 12, title: "Quantum Waves & Silence", artist: "Physics Study", cover: "assets/student-dashboard-background.png", src: "assets/song-12.mp3", chords: [[164.81, 196.00, 246.94], [130.81, 164.81, 196.00], [196.00, 246.94, 293.66], [146.83, 174.61, 220.00]] },
  { id: 13, title: "Calculus & Clarity", artist: "Math Ambience", cover: "assets/built-for-more-cover.jpeg", src: "assets/song-13.mp3", chords: [[261.63, 329.63, 392.00], [174.61, 220.00, 261.63], [146.83, 174.61, 220.00], [196.00, 246.94, 293.66]] },
  { id: 14, title: "Misty Mountain Dawn", artist: "Nature Piano", cover: "assets/nature-sunrise-background.png", src: "assets/song-14.mp3", chords: [[196.00, 246.94, 293.66], [220.00, 261.63, 329.63], [174.61, 220.00, 261.63], [261.63, 329.63, 392.00]] },
  { id: 15, title: "Library Study Session", artist: "Quiet Room", cover: "assets/student-dashboard-background.png", src: "assets/song-15.mp3", chords: [[220.00, 277.18, 329.63], [185.00, 220.00, 277.18], [146.83, 185.00, 220.00], [164.81, 207.65, 246.94]] },
  { id: 16, title: "Starlight Notebook", artist: "Night Revision", cover: "assets/built-for-more-cover.jpeg", src: "assets/song-16.mp3", chords: [[174.61, 220.00, 261.63], [196.00, 246.94, 293.66], [164.81, 196.00, 246.94], [220.00, 261.63, 329.63]] },
  { id: 17, title: "Golden Horizon Breeze", artist: "Acoustic Calm", cover: "assets/nature-sunrise-background.png", src: "assets/song-17.mp3", chords: [[261.63, 329.63, 392.00], [246.94, 293.66, 392.00], [220.00, 261.63, 329.63], [196.00, 246.94, 293.66]] },
  { id: 18, title: "Thermodynamics Drift", artist: "Deep Focus", cover: "assets/student-dashboard-background.png", src: "assets/song-18.mp3", chords: [[146.83, 174.61, 220.00], [233.08, 293.66, 349.23], [174.61, 220.00, 261.63], [130.81, 164.81, 196.00]] },
  { id: 19, title: "Forest Stream Harmony", artist: "Nature Soundscape", cover: "assets/nature-sunrise-background.png", src: "assets/song-19.mp3", chords: [[196.00, 246.94, 293.66], [130.81, 164.81, 196.00], [220.00, 261.63, 329.63], [146.83, 185.00, 220.00]] },
  { id: 20, title: "Focused Mindsets", artist: "Study Synth", cover: "assets/built-for-more-cover.jpeg", src: "assets/song-20.mp3", chords: [[220.00, 261.63, 329.63], [261.63, 329.63, 392.00], [196.00, 246.94, 293.66], [174.61, 220.00, 261.63]] },
  { id: 21, title: "Crystal Clear Equations", artist: "Lo-Fi Piano", cover: "assets/student-dashboard-background.png", src: "assets/song-21.mp3", chords: [[261.63, 329.63, 392.00], [220.00, 261.63, 329.63], [146.83, 174.61, 220.00], [196.00, 246.94, 293.66]] },
  { id: 22, title: "Soft Clouds & Lecture Notes", artist: "Chill Hop", cover: "assets/nature-sunrise-background.png", src: "assets/song-22.mp3", chords: [[174.61, 220.00, 261.63], [164.81, 196.00, 246.94], [220.00, 261.63, 329.63], [196.00, 246.94, 293.66]] },
  { id: 23, title: "Differential Dreams", artist: "Ambient Flow", cover: "assets/built-for-more-cover.jpeg", src: "assets/song-23.mp3", chords: [[293.66, 369.99, 440.00], [196.00, 246.94, 293.66], [220.00, 277.18, 329.63], [293.66, 369.99, 440.00]] },
  { id: 24, title: "Serene Evening Glow", artist: "Soft Keys", cover: "assets/nature-sunrise-background.png", src: "assets/song-24.mp3", chords: [[164.81, 207.65, 246.94], [220.00, 277.18, 329.63], [146.83, 185.00, 220.00], [196.00, 246.94, 293.66]] },
  { id: 25, title: "Laboratory Calm", artist: "Minimalist Piano", cover: "assets/student-dashboard-background.png", src: "assets/song-25.mp3", chords: [[261.63, 329.63, 392.00], [196.00, 246.94, 293.66], [174.61, 220.00, 261.63], [196.00, 246.94, 293.66]] },
  { id: 26, title: "Steady Progress", artist: "Motivational Lo-Fi", cover: "assets/built-for-more-cover.jpeg", src: "assets/song-26.mp3", chords: [[220.00, 261.63, 329.63], [174.61, 220.00, 261.63], [196.00, 246.94, 293.66], [261.63, 329.63, 392.00]] },
  { id: 27, title: "Sunrise Over Hills", artist: "Morning Ambience", cover: "assets/nature-sunrise-background.png", src: "assets/song-27.mp3", chords: [[293.66, 369.99, 440.00], [220.00, 277.18, 329.63], [246.94, 293.66, 369.99], [196.00, 246.94, 293.66]] },
  { id: 28, title: "Midnight Chapter Review", artist: "Calm Night", cover: "assets/student-dashboard-background.png", src: "assets/song-28.mp3", chords: [[130.81, 164.81, 196.00], [174.61, 220.00, 261.63], [220.00, 261.63, 329.63], [196.00, 246.94, 293.66]] },
  { id: 29, title: "Peaceful Mind, Bright Future", artist: "Study Harmony", cover: "assets/built-for-more-cover.jpeg", src: "assets/song-29.mp3", chords: [[261.63, 329.63, 392.00], [220.00, 261.63, 329.63], [196.00, 246.94, 293.66], [174.61, 220.00, 261.63]] },
  { id: 30, title: "Success & Determination", artist: "Niru Study Notes", cover: "assets/nature-sunrise-background.png", src: "assets/song-30.mp3", chords: [[261.63, 329.63, 392.00], [174.61, 220.00, 261.63], [196.00, 246.94, 293.66], [261.63, 329.63, 392.00]] }
];

let currentSongIndex = 0;
let isMusicPlaying = false;
let usingSynthFallback = false;
let synthCtx = null;
let synthTimer = null;
let synthStep = 0;

function stopSynthAudio(){
  if(synthTimer){ clearInterval(synthTimer); synthTimer = null; }
  usingSynthFallback = false;
}

function startSynthForSong(song){
  stopSynthAudio();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if(!AudioCtx) return false;
  if(!synthCtx) synthCtx = new AudioCtx();
  if(synthCtx.state === "suspended") synthCtx.resume().catch(()=>{});
  usingSynthFallback = true;
  synthStep = 0;
  const playChord = () => {
    if(!usingSynthFallback || !isMusicPlaying) return;
    const chords = song.chords || [[261.63, 329.63, 392.00]];
    const freqs = chords[synthStep % chords.length];
    synthStep++;
    const now = synthCtx.currentTime;
    freqs.forEach(f => {
      const osc = synthCtx.createOscillator();
      const gain = synthCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.035, now + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
      osc.connect(gain);
      gain.connect(synthCtx.destination);
      osc.start(now);
      osc.stop(now + 2.7);
    });
  };
  playChord();
  synthTimer = setInterval(playChord, 2800);
  return true;
}

function stopAllMusicAudio(){
  const audio = $("studyAudio");
  if(audio){
    audio.pause();
    audio.currentTime = 0;
  }
  stopSynthAudio();
  isMusicPlaying = false;
}

function notice(message, error=false) {
  const n=$("notice"); n.textContent=message; n.className="notice show"+(error?" error":"");
  window.scrollTo({top:0,behavior:"smooth"});
}
function safe(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function showForm(which){
  ["loginForm","registerForm","forgotForm"].forEach(id=>$(id).classList.toggle("hidden",id!==which));
  $("authTitle").textContent=which==="loginForm"?"Student Login":which==="registerForm"?"Create an account":"Forgot password";
  $("authDescription").textContent=which==="loginForm"?"Sign in using your registered email address and password.":"";
  $("notice").className="notice";
}
function showView(which){
  ["authView","studentView","adminView","musicCollectionView","resultsPageView","notificationsView"].forEach(id=>$(id)?.classList.toggle("hidden",id!==which));
  document.body.classList.toggle("auth-mode",which==="authView");
  closeHeaderMenu();
}
function closeHeaderMenu(){
  $("headerMenuDropdown")?.classList.add("hidden");
  $("headerMenuBackdrop")?.classList.add("hidden");
}
function toggleHeaderMenu(){
  const dropdown=$("headerMenuDropdown"), backdrop=$("headerMenuBackdrop");
  if(!dropdown||!backdrop) return;
  const isHidden=dropdown.classList.contains("hidden");
  dropdown.classList.toggle("hidden",!isHidden);
  backdrop.classList.toggle("hidden",!isHidden);
}
function goHome(){
  if(!auth.currentUser){ showView("authView"); showForm("loginForm"); return; }
  if(isAdmin(auth.currentUser)) showView("adminView");
  else showView("studentView");
}
function validPhone(p){return /^[6-9]\d{9}$/.test(p);}
function err(e){
 const m={"auth/email-already-in-use":"This email is already registered.","auth/invalid-credential":"Incorrect email or password.","auth/weak-password":"Use at least 8 characters for your password.","auth/too-many-requests":"Too many attempts. Please wait and try again.","auth/network-request-failed":"Network error. Check your internet connection.","permission-denied":"Firestore denied the action. Check that the supplied rules are published."};
 return m[e.code]||e.message||"Something went wrong.";
}
async function getProfile(uid){const s=await getDoc(doc(db,"users",uid));return s.exists()?{uid,...s.data()}:null;}
function isAdmin(u){return !!u && u.uid === ADMIN_UID;}

// Load & Save Official Bengaluru North University WhatsApp Channel URL in Firestore
async function loadWhatsappChannelSetting(){
  try{
    const snap=await getDoc(doc(db,"settings","notifications"));
    const dbUrl=snap.exists()?(snap.data().whatsappChannelUrl||"").trim():"";
    const url=dbUrl||DEFAULT_BNU_WHATSAPP_URL;
    if($("whatsappChannelUrlInput")) $("whatsappChannelUrlInput").value=url;
    const joinBtn=$("joinWhatsappBtn"), unavail=$("whatsappUnavailableMsg");
    if(joinBtn && unavail){
      if(url){
        joinBtn.href=url;
        joinBtn.classList.remove("hidden");
        unavail.classList.add("hidden");
      }else{
        joinBtn.href="#";
        joinBtn.classList.add("hidden");
        unavail.classList.remove("hidden");
      }
    }
    return url;
  }catch(ex){
    console.warn("Could not load WhatsApp channel setting:",ex);
    if($("joinWhatsappBtn")) $("joinWhatsappBtn").href=DEFAULT_BNU_WHATSAPP_URL;
    return DEFAULT_BNU_WHATSAPP_URL;
  }
}

$("whatsappSettingsForm")?.addEventListener("submit",async e=>{
  e.preventDefault();
  if(!isAdmin(auth.currentUser)) return;
  const url=$("whatsappChannelUrlInput").value.trim();
  if(!url) return notice("Please enter a valid WhatsApp Channel URL.",true);
  try{
    await setDoc(doc(db,"settings","notifications"),{
      whatsappChannelUrl:url,
      updatedAt:serverTimestamp(),
      updatedBy:auth.currentUser.uid
    },{merge:true});
    notice("Official WhatsApp Channel link saved.");
  }catch(ex){notice(err(ex),true);}
});

// ---------------- Admin Notifications & Announcements System ----------------
let unsubAnnouncements = null;
let latestAnnouncements = [];

function updateNotifBadge(count){
  const badge=$("headerNotifBadge");
  if(!badge) return;
  const n=Math.max(0,Number(count)||0);
  if(n>0){
    badge.textContent=n>99?"99+":String(n);
    badge.classList.remove("hidden");
  }else{
    badge.textContent="";
    badge.classList.add("hidden");
  }
}

function renderNotificationsViews(){
  const uid=auth.currentUser?.uid;
  const studentList=$("studentNotificationsList");
  if(studentList){
    studentList.innerHTML=latestAnnouncements.length?latestAnnouncements.map(item=>{
      const dt=item.createdAt?.toDate?.().toLocaleString?.()||"Just now";
      return `<article class="notif-feed-card">
        <div class="notif-feed-head">
          <span class="notif-sender-badge">🛡️ Admin</span>
          <span class="notif-feed-time">${safe(dt)}</span>
        </div>
        <h3>${safe(item.title||"Announcement")}</h3>
        <p>${safe(item.message||"")}</p>
      </article>`;
    }).join(""):'<div class="list-item">No notifications from Admin yet.</div>';
  }

  const adminList=$("adminNotificationsList");
  if(adminList && isAdmin(auth.currentUser)){
    adminList.innerHTML=latestAnnouncements.length?latestAnnouncements.map(item=>{
      const dt=item.createdAt?.toDate?.().toLocaleString?.()||"Just now";
      return `<div class="list-item">
        <div>
          <strong>${safe(item.title||"Announcement")}</strong>
          <p>Sent by: <strong>Admin</strong> · ${safe(dt)}</p>
          <p>${safe(item.message||"")}</p>
        </div>
        <div class="actions">
          <button type="button" class="danger" data-delete-notif="${safe(item.id)}">Delete</button>
        </div>
      </div>`;
    }).join(""):'<div class="list-item">No notifications sent yet.</div>';
  }

  if(uid && !isAdmin(auth.currentUser)){
    const unread=latestAnnouncements.filter(item=>!Array.isArray(item.readBy)||!item.readBy.includes(uid)).length;
    updateNotifBadge(unread);
  }else{
    updateNotifBadge(0);
  }
}

function markAllNotificationsReadForStudent(){
  const uid=auth.currentUser?.uid;
  if(!uid || isAdmin(auth.currentUser)) return;
  latestAnnouncements.forEach(item=>{
    if(!Array.isArray(item.readBy)||!item.readBy.includes(uid)){
      updateDoc(doc(db,"announcements",item.id),{readBy:arrayUnion(uid)}).catch(console.warn);
    }
  });
}

function startNotificationsListener(){
  if(unsubAnnouncements){unsubAnnouncements();unsubAnnouncements=null;}
  if(!auth.currentUser){
    latestAnnouncements=[];
    updateNotifBadge(0);
    return;
  }
  const q=query(collection(db,"announcements"),orderBy("createdAt","desc"),limit(50));
  unsubAnnouncements=onSnapshot(q,snap=>{
    latestAnnouncements=snap.docs.map(d=>({id:d.id,...d.data()}));
    renderNotificationsViews();
    if(!$("notificationsView")?.classList.contains("hidden")){
      markAllNotificationsReadForStudent();
    }
  },ex=>console.warn("Notifications listener error:",ex));
}

$("sendNotificationForm")?.addEventListener("submit",async e=>{
  e.preventDefault();
  if(!isAdmin(auth.currentUser)) return;
  const title=$("notifTitleInput").value.trim();
  const message=$("notifMessageInput").value.trim();
  if(!title||!message) return notice("Enter both title and message.",true);
  try{
    await addDoc(collection(db,"announcements"),{
      title,
      message,
      senderName:"Admin",
      senderUid:auth.currentUser.uid,
      readBy:[],
      createdAt:serverTimestamp()
    });
    e.target.reset();
    notice("Notification sent to all students as Admin.");
  }catch(ex){notice(err(ex),true);}
});

$("adminNotificationsList")?.addEventListener("click",async e=>{
  const btn=e.target.closest("[data-delete-notif]");
  if(!btn||!isAdmin(auth.currentUser)) return;
  if(!confirm("Delete this notification?")) return;
  try{
    await deleteDoc(doc(db,"announcements",btn.dataset.deleteNotif));
    notice("Notification deleted.");
  }catch(ex){notice(err(ex),true);}
});

// ---------------- Menu Options & Topbar Icons ----------------
$("headerMenuBtn")?.addEventListener("click",toggleHeaderMenu);
$("headerMenuBackdrop")?.addEventListener("click",closeHeaderMenu);

$("menuHomeOption")?.addEventListener("click",()=>{
  closeHeaderMenu();
  goHome();
});

$("menuMusicOption")?.addEventListener("click",()=>{
  closeHeaderMenu();
  renderMusicCollection();
  showView("musicCollectionView");
});
$("closeMusicSectionBtn")?.addEventListener("click",goHome);

$("menuResultsOption")?.addEventListener("click",async()=>{
  closeHeaderMenu();
  showView("resultsPageView");
  await loadWhatsappChannelSetting();
});
$("closeResultsSectionBtn")?.addEventListener("click",goHome);

$("menuSignOutOption")?.addEventListener("click",async()=>{
  closeHeaderMenu();
  closeFloatingMusicPlayer();
  await signOut(auth);
  profile=null;
  showView("authView");
  showForm("loginForm");
});

$("headerNotifBtn")?.addEventListener("click",()=>{
  closeHeaderMenu();
  renderNotificationsViews();
  showView("notificationsView");
  markAllNotificationsReadForStudent();
});
$("closeNotificationsBtn")?.addEventListener("click",goHome);

$("headerMsgBtn")?.addEventListener("click",()=>{
  closeHeaderMenu();
  ensureChatUI();
  toggleChat(true);
});

// ---------------- 30-Song Music Collection & Floating Player ----------------
function showFloatingMusicPlayer(){
  $("floatingMusicPlayer")?.classList.remove("hidden");
}

function closeFloatingMusicPlayer(){
  stopAllMusicAudio();
  $("floatingMusicPlayer")?.classList.add("hidden");
  syncMusicUI();
}

function syncMusicUI(){
  const song=STUDY_PLAYLIST[currentSongIndex]||STUDY_PLAYLIST[0];
  if($("collectionCover")) $("collectionCover").src=song.cover;
  if($("collectionCurrentTitle")) $("collectionCurrentTitle").textContent=`${song.id}. ${song.title}`;
  if($("collectionPlaybackState")) $("collectionPlaybackState").textContent=isMusicPlaying?"Playing now":"Paused / Stopped";
  if($("fmpSongTitle")) $("fmpSongTitle").textContent=`${song.id}. ${song.title}`;
  if($("fmpPlayPauseBtn")) $("fmpPlayPauseBtn").textContent=isMusicPlaying?"Ⅱ Pause":"▶ Play";
  renderMusicCollection();
}

async function playSongAtIndex(index){
  const normalized=(index + STUDY_PLAYLIST.length) % STUDY_PLAYLIST.length;
  const song=STUDY_PLAYLIST[normalized];
  const audio=$("studyAudio");
  if(!audio) return;

  if(normalized===currentSongIndex && isMusicPlaying){
    pauseCurrentSong();
    return;
  }

  stopAllMusicAudio();
  currentSongIndex=normalized;
  audio.src=song.src;

  showFloatingMusicPlayer();
  isMusicPlaying=true;
  syncMusicUI();

  try{
    await audio.play();
    usingSynthFallback=false;
    syncMusicUI();
  }catch(_){
    const started=startSynthForSong(song);
    isMusicPlaying=started;
    syncMusicUI();
  }
}

function pauseCurrentSong(){
  const audio=$("studyAudio");
  if(audio && !audio.paused) audio.pause();
  stopSynthAudio();
  isMusicPlaying=false;
  syncMusicUI();
}

async function resumeCurrentSong(){
  const song=STUDY_PLAYLIST[currentSongIndex]||STUDY_PLAYLIST[0];
  const audio=$("studyAudio");
  showFloatingMusicPlayer();
  isMusicPlaying=true;
  syncMusicUI();
  try{
    if(audio && audio.src) await audio.play();
    else throw new Error("No audio element");
  }catch(_){
    const started=startSynthForSong(song);
    isMusicPlaying=started;
    syncMusicUI();
  }
}

function stopCurrentSongKeepPlayer(){
  stopAllMusicAudio();
  syncMusicUI();
}

function renderMusicCollection(){
  const container=$("songListContainer");
  if(!container) return;
  container.innerHTML=STUDY_PLAYLIST.map((song,idx)=>{
    const active=idx===currentSongIndex;
    const btnLabel=active&&isMusicPlaying?"Ⅱ Pause":"▶ Play";
    return `<div class="song-row ${active?"active":""}">
      <img src="${safe(song.cover)}" alt="${safe(song.title)}" class="song-row-cover">
      <div class="song-row-info">
        <strong>${song.id}. ${safe(song.title)}</strong>
        <small>${safe(song.artist)}${active&&isMusicPlaying?" · Playing":""}</small>
      </div>
      <button type="button" class="soft-button" data-play-song="${idx}">${btnLabel}</button>
    </div>`;
  }).join("");
}

$("songListContainer")?.addEventListener("click",e=>{
  const btn=e.target.closest("[data-play-song]");
  if(!btn) return;
  playSongAtIndex(Number(btn.dataset.playSong));
});

$("collectionStopBtn")?.addEventListener("click",stopCurrentSongKeepPlayer);

// Floating Player Button Listeners
$("fmpPlayPauseBtn")?.addEventListener("click",()=>{
  if(isMusicPlaying) pauseCurrentSong();
  else resumeCurrentSong();
});
$("fmpNextBtn")?.addEventListener("click",()=>{
  playSongAtIndex(currentSongIndex + 1);
});
$("fmpStopBtn")?.addEventListener("click",stopCurrentSongKeepPlayer);
$("fmpCloseBtn")?.addEventListener("click",closeFloatingMusicPlayer);

$("studyAudio")?.addEventListener("ended",()=>{
  playSongAtIndex(currentSongIndex + 1);
});

function semesterButtons(target, selected, callback){
 $(target).innerHTML=["All",1,2,3,4,5,6].map(v=>`<button class="tab ${String(v)===String(selected)?"active":""}" data-sem="${v}">${v==="All"?"All":"Semester "+v}</button>`).join("");
 $(target).querySelectorAll("button").forEach(b=>b.onclick=()=>callback(b.dataset.sem));
}
async function readMaterials(){
 const snap=await getDocs(query(collection(db,"materials"),orderBy("createdAt","desc"),limit(200)));
 return snap.docs.map(d=>({id:d.id,...d.data()}));
}
function renderMaterialCards(target,items,semester,admin=false){
 const filtered=items.filter(m=>semester==="All"||String(m.semester)===String(semester));
 $(target).innerHTML=filtered.length?filtered.map(m=>`<article class="material-card"><h3>${safe(m.title)}</h3><p class="muted">Semester ${safe(m.semester)}</p><a href="${safe(m.url)}" target="_blank" rel="noopener">Open PDF ↗</a>${admin?` <button class="danger" data-delete-material="${safe(m.id)}">Delete</button>`:""}</article>`).join(""):'<div class="list-item">No study materials published for this semester yet.</div>';
}
async function renderStudent(profileData){
 profile=profileData;
 $("studentWelcome").textContent=profileData.name||"Student account";
 $("studentEmail").textContent=profileData.email||"";
 const approved=profileData.status==="approved";
 $("studentStatus").textContent=approved?"Approved":`Account ${profileData.status||"pending"}`;
 $("studentStatus").className="status "+(approved?"approved":"");
 showView("studentView");
 $("studentMaterials").innerHTML='<div class="list-item">Loading study materials…</div>';
 semesterButtons("studentSemesterTabs",studentSemester,v=>{
   studentSemester=v;
   if(window.__studentMaterials) renderMaterialCards("studentMaterials",window.__studentMaterials,studentSemester);
 });
 if(!approved){$("studentMaterials").innerHTML='<div class="list-item">Your account is awaiting approval.</div>';return;}
 try{
   const [materials]=await Promise.all([readMaterials(),loadWhatsappChannelSetting()]);
   window.__studentMaterials=materials;
   renderMaterialCards("studentMaterials",materials,studentSemester);
 }catch(ex){$("studentMaterials").innerHTML=`<div class="list-item">${safe(err(ex))}</div>`;}
}
async function renderAdmin(){
 showView("adminView");
 $("adminEmail").textContent=auth.currentUser?.email||"";
 const [users,presenceSnap,materials]=await Promise.all([
   getDocs(query(collection(db,"users"),limit(500))),
   getDocs(query(collection(db,"presence"),limit(500))),
   readMaterials(),
   loadWhatsappChannelSetting()
 ]);
 const students=users.docs.map(d=>({uid:d.id,...d.data()})).filter(u=>u.role==="student");
 cachedStudents=students;
 const pending=students.filter(s=>s.status==="pending"),approved=students.filter(s=>s.status==="approved"),rejected=students.filter(s=>s.status==="rejected");
 $("studentCounts").textContent=`Pending: ${pending.length}  ·  Approved: ${approved.length}  ·  Rejected: ${rejected.length}`;
 const shown=students.filter(s=>s.status===selectedStudentStatus);
 $("studentList").innerHTML=shown.length?shown.map(s=>`<div class="list-item"><div><strong>${safe(s.name)}</strong><p>${safe(s.email)}</p><p>UID: ${safe(s.uid)}</p></div><div class="actions">${s.status==="pending"?`<button class="approve" data-review="${safe(s.uid)}" data-status="approved">Approve</button><button class="danger" data-review="${safe(s.uid)}" data-status="rejected">Reject</button>`:""}<details class="student-menu"><summary aria-label="Student options">⋮</summary><div class="student-menu-items"><button type="button" data-student-info="${safe(s.uid)}">Information</button><button type="button" data-student-edit="${safe(s.uid)}">Edit details</button>${s.status!=="pending"?`<button type="button" data-review="${safe(s.uid)}" data-status="pending">Move to Pending</button>`:""}<button type="button" class="menu-delete" data-student-delete="${safe(s.uid)}">Delete profile</button></div></details></div></div>`).join(""):'<div class="list-item">No students in this category.</div>';
 const presenceMap=new Map(presenceSnap.docs.map(d=>[d.id,d.data()]));
 const onlineNow=approved.filter(s=>isOnline(presenceMap.get(s.uid))).length;
 $("presenceTotal").textContent=String(approved.length);
 $("presenceOnline").textContent=String(onlineNow);
 $("presenceOffline").textContent=String(Math.max(0,approved.length-onlineNow));
 const draw=()=>{semesterButtons("adminSemesterTabs",adminSemester,v=>{adminSemester=v;draw();});renderMaterialCards("adminMaterialCards",materials,adminSemester,true);};
 draw();
 $("adminMaterials").innerHTML=materials.length?materials.map(m=>`<div class="list-item"><div><strong>${safe(m.title)}</strong><p>Semester ${safe(m.semester)}</p></div><div class="actions"><a href="${safe(m.url)}" target="_blank" rel="noopener">Open PDF</a><button class="danger" data-delete-material="${safe(m.id)}">Delete</button></div></div>`).join(""):'<div class="list-item">No materials added yet.</div>';
 renderNotificationsViews();
 showView("adminView");
}
async function recordLogin(user){
 await addDoc(collection(db,"loginHistory"),{uid:user.uid,email:user.email||"",at:serverTimestamp()});
}

async function updatePresence(user, studentProfile=profile){
 await setDoc(doc(db,"presence",user.uid),{uid:user.uid,name:studentProfile?.name||"Student",email:user.email||"",lastSeen:serverTimestamp()},{merge:true});
}
function onPresenceVisible(){if(document.visibilityState==="visible"&&auth.currentUser&&!isAdmin(auth.currentUser))updatePresence(auth.currentUser,profile).catch(console.warn);}
function startPresence(user, studentProfile){
 stopPresence(); profile=studentProfile; updatePresence(user,studentProfile).catch(console.warn);
 presenceTimer=setInterval(()=>updatePresence(user,studentProfile).catch(console.warn),30000);
 document.addEventListener("visibilitychange",onPresenceVisible);
}
function stopPresence(){
 if(presenceTimer){clearInterval(presenceTimer);presenceTimer=null;}
 document.removeEventListener("visibilitychange",onPresenceVisible);
}
function isOnline(p){const t=p?.lastSeen?.toDate?.()?.getTime?.();return !!t&&(Date.now()-t)<ONLINE_WINDOW_MS;}
async function showPresenceList(which){
 $("presenceDetail").classList.remove("hidden");$("studentHistoryPanel").classList.add("hidden");
 const list=$("presenceDetailList");list.innerHTML='<div class="list-item">Loading students…</div>';
 try{
  const [us,ps]=await Promise.all([getDocs(query(collection(db,"users"),limit(500))),getDocs(query(collection(db,"presence"),limit(500)))]);
  cachedStudents=us.docs.map(d=>({uid:d.id,...d.data()})).filter(s=>s.role==="student"&&s.status==="approved");
  const pm=new Map(ps.docs.map(d=>[d.id,d.data()]));
  const arr=which==="all"?cachedStudents:cachedStudents.filter(s=>isOnline(pm.get(s.uid))===(which==="online"));
  $("presenceDetailTitle").textContent=`${which==="all"?"All approved":which==="online"?"Online":"Offline"} students (${arr.length})`;
  list.innerHTML=arr.length?arr.map(s=>`<button class="student-presence-row" data-student-history="${safe(s.uid)}"><span><strong>${safe(s.name||"Student")}</strong><small>${safe(s.phone||s.email||"")}</small></span><span class="presence-dot ${isOnline(pm.get(s.uid))?"online":"offline"}">${isOnline(pm.get(s.uid))?"Online":"Offline"} · View history →</span></button>`).join(""):'<div class="list-item">No students in this category.</div>';
 }catch(e){list.innerHTML=`<div class="list-item">${safe(err(e))}</div>`;}
}
async function showStudentHistory(uid){
 $("presenceDetail").classList.add("hidden");$("studentHistoryPanel").classList.remove("hidden");
 const s=cachedStudents.find(x=>x.uid===uid);$("studentHistoryTitle").textContent=`Login history: ${s?.name||"Student"}`;
 const list=$("studentHistoryList");list.innerHTML='<div class="list-item">Loading the latest 20 records…</div>';
 try{
  const snap=await getDocs(query(collection(db,"loginHistory"),where("uid","==",uid)));
  const records=snap.docs.map(d=>d.data()).sort((a,b)=>(b.at?.toMillis?.()||0)-(a.at?.toMillis?.()||0)).slice(0,20);
  list.innerHTML=records.map((x,i)=>{const dt=x.at?.toDate?.().toLocaleString()||"Time unavailable";return `<div class="history-row"><span class="history-number">${i+1}</span><div><strong>${safe(dt)}</strong><small>${safe(x.email||s?.email||"")}</small></div></div>`;}).join("")||'<div class="list-item">No login history recorded for this student yet.</div>';
 }catch(e){list.innerHTML=`<div class="list-item">${safe(err(e))}</div>`;}
}
$("showRegister").onclick=()=>showForm("registerForm");$("showLogin").onclick=()=>showForm("loginForm");$("forgotLink").onclick=()=>showForm("forgotForm");$("forgotBack").onclick=()=>showForm("loginForm");
$("showPassword").onchange=e=>$("loginPassword").type=e.target.checked?"text":"password";

$("registerForm").addEventListener("submit",async e=>{
 e.preventDefault();const name=$("regName").value.trim(),email=$("regEmail").value.trim().toLowerCase(),password=$("regPassword").value;
 if(password!==$("regConfirm").value)return notice("Passwords do not match.",true);
 try{
  const c=await createUserWithEmailAndPassword(auth,email,password);
  await setDoc(doc(db,"users",c.user.uid),{name,email,role:"student",status:"pending",createdAt:serverTimestamp()});
  await signOut(auth);e.target.reset();showForm("loginForm");notice("Registration submitted. Please wait for administrator approval.");
 }catch(ex){notice(err(ex),true);}
});
$("loginForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const submitButton=e.submitter||$("loginForm").querySelector('button[type="submit"]');
 if(submitButton?.disabled) return;
 if(submitButton){submitButton.disabled=true;submitButton.textContent="Signing in…";}
 try{
  const email=$("loginEmail").value.trim().toLowerCase();
  const c=await signInWithEmailAndPassword(auth,email,$("loginPassword").value);
  recordLogin(c.user).catch(ex=>console.warn("Login history could not be saved:",ex));
 }catch(ex){notice(err(ex),true);}
 finally{if(submitButton){submitButton.disabled=false;submitButton.textContent="Sign In";}}
});
$("forgotForm").addEventListener("submit",async e=>{
 e.preventDefault();try{
  const email=$("forgotEmail").value.trim().toLowerCase();
  await sendPasswordResetEmail(auth,email);
  e.target.reset();showForm("loginForm");notice("Password-reset link sent. Check your inbox and spam folder.");
 }catch(ex){notice(err(ex),true);}
});
$("studentLogout").onclick=async()=>{closeFloatingMusicPlayer();await signOut(auth);profile=null;showView("authView");showForm("loginForm");};
$("adminLogout").onclick=$("studentLogout").onclick;
$("refreshAdmin").onclick=async()=>{try{await renderAdmin();notice("Student list refreshed.");}catch(e){notice(err(e),true);}};
document.querySelectorAll(".status-tabs .tab").forEach(b=>b.onclick=async()=>{selectedStudentStatus=b.dataset.status;document.querySelectorAll(".status-tabs .tab").forEach(x=>x.classList.toggle("active",x===b));await renderAdmin();});
$("studentList").addEventListener("click",async e=>{
 const b=e.target.closest("[data-review]");if(!b||!isAdmin(auth.currentUser))return;
 try{await setDoc(doc(db,"users",b.dataset.review),{status:b.dataset.status,reviewedAt:serverTimestamp()},{merge:true});await renderAdmin();notice(`Student ${b.dataset.status}.`);}catch(ex){notice(err(ex),true);}
});

let editingStudent = null;
function closeStudentDialog(){ $("studentManageDialog").close(); editingStudent=null; }
$("closeManageDialog").onclick=closeStudentDialog;

$("studentList").addEventListener("click", async e=>{
  const info=e.target.closest("[data-student-info]");
  const edit=e.target.closest("[data-student-edit]");
  if(!isAdmin(auth.currentUser)) return;
  const uid=info?.dataset.studentInfo||edit?.dataset.studentEdit;
  if(!uid) return;
  const student=cachedStudents.find(x=>x.uid===uid);
  if(!student) return notice("Student record not found. Refresh and try again.",true);

  if(info){
    $("manageDialogTitle").textContent="Student information";
    $("manageStudentName").value=student.name||"";
    $("manageStudentEmail").value=student.email||"";
    $("manageStudentStatus").value=student.status||"pending";
    $("manageStudentUid").textContent="UID: "+student.uid;
    $("studentManageForm").querySelectorAll("input,select").forEach(x=>x.disabled=true);
    $("saveStudentDetails").classList.add("hidden");
    $("studentManageDialog").showModal();
  } else if(edit){
    editingStudent=student;
    $("manageDialogTitle").textContent="Edit student details";
    $("manageStudentName").value=student.name||"";
    $("manageStudentEmail").value=student.email||"";
    $("manageStudentStatus").value=student.status||"pending";
    $("manageStudentUid").textContent="UID: "+student.uid;
    $("studentManageForm").querySelectorAll("input,select").forEach(x=>x.disabled=false);
    $("saveStudentDetails").classList.remove("hidden");
    $("studentManageDialog").showModal();
  }
});

$("studentList").addEventListener("click", async e=>{
  const del=e.target.closest("[data-student-delete]");
  if(!del||!isAdmin(auth.currentUser)) return;
  const uid=del.dataset.studentDelete;
  const student=cachedStudents.find(x=>x.uid===uid);
  if(!student) return notice("Student record not found. Refresh and try again.",true);
  const confirmed=confirm(`Delete the Firestore profile for ${student.name||student.email}? This also removes their presence and login-history records. Their Firebase Authentication sign-in account will remain; deleting another user's Auth account requires a paid-plan backend.`);
  if(!confirmed) return;
  try{
    const [presenceSnap,historySnap]=await Promise.all([
      getDocs(query(collection(db,"presence"),where("uid","==",uid))),
      getDocs(query(collection(db,"loginHistory"),where("uid","==",uid)))
    ]);
    const cleanup=[...presenceSnap.docs,...historySnap.docs];
    for(const item of cleanup) await deleteDoc(item.ref);
    await deleteDoc(doc(db,"users",uid));
    await renderAdmin();
    notice("Student profile and associated activity records deleted. Authentication account remains.");
  }catch(ex){notice(err(ex),true);}
});

$("studentManageForm").addEventListener("submit",async e=>{
  e.preventDefault();
  if(!editingStudent||!isAdmin(auth.currentUser)) return;
  const payload={
    uid:editingStudent.uid,
    name:$("manageStudentName").value.trim(),
    email:$("manageStudentEmail").value.trim().toLowerCase(),
    status:$("manageStudentStatus").value
  };
  if(!payload.name) return notice("Enter a valid student name.",true);
  try{
    await setDoc(doc(db,"users",editingStudent.uid),{name:payload.name,status:payload.status},{merge:true});
    closeStudentDialog();
    await renderAdmin();
    notice("Student details updated.");
  }catch(ex){notice(err(ex),true);}
});

$("addMaterialForm").addEventListener("submit",async e=>{
 e.preventDefault();if(!isAdmin(auth.currentUser))return;
 try{await addDoc(collection(db,"materials"),{title:$("materialTitle").value.trim(),semester:Number($("materialSemester").value),url:$("materialUrl").value.trim(),createdAt:serverTimestamp(),createdBy:auth.currentUser.uid});e.target.reset();await renderAdmin();notice("PDF added to the study library.");}catch(ex){notice(err(ex),true);}
});
document.addEventListener("click",async e=>{
 const b=e.target.closest("[data-delete-material]");if(!b||!isAdmin(auth.currentUser))return;
 if(!confirm("Delete this study material?"))return;
 try{await deleteDoc(doc(db,"materials",b.dataset.deleteMaterial));await renderAdmin();notice("Material deleted.");}catch(ex){notice(err(ex),true);}
});
$("changePasswordForm").addEventListener("submit",async e=>{
 e.preventDefault();const p=$("newPassword").value;if(p!==$("confirmNewPassword").value)return notice("Passwords do not match.",true);
 try{await updatePassword(auth.currentUser,p);e.target.reset();notice("Password updated successfully.");}catch(ex){notice(ex.code==="auth/requires-recent-login"?"Please sign out and sign in again before changing your password.":err(ex),true);}
});
$("presenceTotalCard").onclick=()=>showPresenceList("all");
$("presenceOnlineCard").onclick=()=>showPresenceList("online");
$("presenceOfflineCard").onclick=()=>showPresenceList("offline");
$("presenceDetailList").addEventListener("click",e=>{const b=e.target.closest("[data-student-history]");if(b)showStudentHistory(b.dataset.studentHistory);});
$("backToPresence").onclick=()=>{$("studentHistoryPanel").classList.add("hidden");$("presenceDetail").classList.remove("hidden");};
$("backToPresenceDashboard").onclick=()=>{$("presenceDetail").classList.add("hidden");$("studentHistoryPanel").classList.add("hidden");};

// ---------------- Ask the Admin: real-time student/admin messaging ----------------
let chatUnsubMessages = null, chatUnsubConversations = null, activeChatUid = null;
let chatIsOpen = false, studentChatInThread = false;
let adminUnreadListeners = new Map(), adminUnreadCounts = new Map();
let adminConversationRows = [], studentUnreadCount = 0;

function updateFloatingUnreadBadge(count){
 const safeCount=Math.max(0,Number(count)||0);
 const text=safeCount>99?"99+":String(safeCount);
 [$("chatUnreadBadge"),$("headerUnreadBadge")].forEach(badge=>{
  if(!badge) return;
  if(safeCount>0){
   badge.textContent=text;
   badge.classList.remove("hidden");
  }else{
   badge.textContent="";
   badge.classList.add("hidden");
  }
 });
}

function recalculateAdminTotalUnread(){
 let total=0;
 adminUnreadCounts.forEach(c=>{total+=c;});
 updateFloatingUnreadBadge(total);
}

function stopAdminUnreadListeners(){
 adminUnreadListeners.forEach(unsub=>{try{unsub();}catch(_){}});
 adminUnreadListeners.clear();
 adminUnreadCounts.clear();
 updateFloatingUnreadBadge(0);
}

function renderAdminConversationList(){
 const listEl=$("chatConversationList");
 if(!listEl) return;
 listEl.innerHTML=adminConversationRows.length?adminConversationRows.map(c=>{
  const unread=adminUnreadCounts.get(c.id)||0;
  const badgeHtml=unread>0?`<span class="chat-item-unread" aria-label="${unread} unread messages"><span class="chat-blue-dot">🔵</span> ${unread}</span>`:"";
  return `<button type="button" class="chat-conversation ${activeChatUid===c.id?"active":""}" data-chat-uid="${safe(c.id)}"><strong>${safe(c.studentName||c.studentEmail||"Student")}</strong>${badgeHtml}</button>`;
 }).join(""):'<p class="chat-empty">No student messages yet.</p>';
}

function renderStudentEntryList(){
 const listEl=$("chatConversationList");
 if(!listEl) return;
 const badgeHtml=studentUnreadCount>0?`<span class="chat-item-unread" aria-label="${studentUnreadCount} unread messages"><span class="chat-blue-dot">🔵</span> ${studentUnreadCount}</span>`:"";
 listEl.innerHTML=`<button type="button" class="chat-conversation" data-open-admin-thread="1"><strong>Admin</strong>${badgeHtml}</button>`;
}

function syncAdminUnreadWatchers(rows){
 const activeIds=new Set(rows.map(r=>r.id));
 for(const [uid,unsub] of adminUnreadListeners.entries()){
  if(!activeIds.has(uid)){
   try{unsub();}catch(_){}
   adminUnreadListeners.delete(uid);
   adminUnreadCounts.delete(uid);
  }
 }
 for(const row of rows){
  const uid=row.id;
  if(adminUnreadListeners.has(uid)) continue;
  const qUnread=query(
   collection(db,"conversations",uid,"messages"),
   where("senderRole","==","student"),
   where("readByAdmin","==",false)
  );
  const unsub=onSnapshot(qUnread,snap=>{
   const adminUid=auth.currentUser?.uid;
   let count=0;
   snap.docs.forEach(d=>{
    const m=d.data();
    if(Array.isArray(m.hiddenFor)&&adminUid&&m.hiddenFor.includes(adminUid)) return;
    count++;
   });
   adminUnreadCounts.set(uid,count);
   recalculateAdminTotalUnread();
   renderAdminConversationList();
  },errSnap=>console.warn("Unread listener error:",errSnap));
  adminUnreadListeners.set(uid,unsub);
 }
 recalculateAdminTotalUnread();
}

function ensureChatUI(){
 if(document.getElementById("chatLauncher")) return;
 document.body.insertAdjacentHTML("beforeend", `
  <button id="chatLauncher" class="chat-launcher hidden" type="button" aria-label="Open messages">✉<span id="chatUnreadBadge" class="chat-unread-badge hidden"></span></button>
  <section id="chatPanel" class="chat-panel hidden" aria-label="Messages">
   <header class="chat-header">
    <div class="chat-header-left">
     <button id="chatBackBtn" class="hidden" type="button" aria-label="Back">←</button>
     <div><strong id="chatHeading">Ask the Admin</strong><small id="chatSubheading">Send a message</small></div>
    </div>
    <div class="chat-header-actions"><button id="chatMenuBtn" type="button" aria-label="Chat options">⋮</button><button id="chatClose" type="button" aria-label="Close messages">×</button></div>
   </header>
   <div id="chatHeaderMenu" class="chat-header-menu hidden"><button type="button" data-chat-action="clear">Clear chat for me</button></div>
   <div id="chatConversationList" class="chat-conversation-list hidden"></div>
   <div id="chatMessages" class="chat-messages"><p class="chat-empty">Loading messages…</p></div>
   <form id="chatComposer" class="chat-composer"><textarea id="chatInput" rows="2" maxlength="2000" placeholder="Write your message…" required></textarea><button id="chatSend" type="submit">Send</button></form>
   <p id="chatNote" class="chat-note">Note: Admin will see your message only when they open the app. Please don't worry if you don't receive an immediate reply. Thank you for your patience!</p>
  </section>`);
 $("chatLauncher").onclick=()=>toggleChat(true);
 $("chatClose").onclick=()=>toggleChat(false);
 $("chatBackBtn").onclick=()=>{
  if(isAdmin(auth.currentUser)) showAdminStudentListView();
  else showStudentEntryView();
 };
 $("chatMenuBtn").onclick=()=> $("chatHeaderMenu").classList.toggle("hidden");
 $("chatHeaderMenu").addEventListener("click",async e=>{
  const action=e.target.closest("[data-chat-action]")?.dataset.chatAction;
  $("chatHeaderMenu").classList.add("hidden");
  if(action==="clear") await clearChatForMe();
 });
 $("chatComposer").addEventListener("submit",sendChatMessage);
 const messageBox=$("chatMessages");
 let pressTimer=null, pressStart=null;
 const cancelPress=()=>{if(pressTimer){clearTimeout(pressTimer);pressTimer=null;}};
 messageBox.addEventListener("pointerdown",e=>{
  const bubble=e.target.closest("[data-message-id]");
  if(!bubble) return;
  cancelPress(); pressStart={x:e.clientX,y:e.clientY};
  pressTimer=setTimeout(()=>{
   pressTimer=null;
   showMessageMenu(bubble.dataset.messageId, bubble.dataset.senderUid, bubble.dataset.messageText, e.clientX, e.clientY);
  },550);
 });
 messageBox.addEventListener("pointermove",e=>{
  if(pressStart && Math.hypot(e.clientX-pressStart.x,e.clientY-pressStart.y)>12) cancelPress();
 });
 ["pointerup","pointercancel","pointerleave"].forEach(type=>messageBox.addEventListener(type,cancelPress));
 messageBox.addEventListener("contextmenu",e=>{
  const bubble=e.target.closest("[data-message-id]");
  if(!bubble) return;
  e.preventDefault();
  showMessageMenu(bubble.dataset.messageId,bubble.dataset.senderUid,bubble.dataset.messageText,e.clientX,e.clientY);
 });
 document.addEventListener("click",e=>{
  if(!e.target.closest("#chatActionMenu")) closeMessageMenu();
  if(!e.target.closest("#chatHeaderMenu")&&!e.target.closest("#chatMenuBtn")) $("chatHeaderMenu")?.classList.add("hidden");
 });
}
function toggleChat(open){
 chatIsOpen=open;
 $("chatPanel").classList.toggle("hidden",!open);
 $("chatLauncher").classList.toggle("chat-launcher-open",open);
 closeMessageMenu();
 $("chatHeaderMenu")?.classList.add("hidden");
 if(open){
  if(isAdmin(auth.currentUser)){
   showAdminStudentListView();
   loadAdminConversations();
  }else if(auth.currentUser){
   if(studentUnreadCount>0){
    showStudentEntryView();
   }else{
    openStudentThreadView();
   }
  }
 }else{
  if(!isAdmin(auth.currentUser)) studentChatInThread=false;
 }
}
function stopChatListeners(){
 if(chatUnsubMessages){chatUnsubMessages();chatUnsubMessages=null;}
 if(chatUnsubConversations){chatUnsubConversations();chatUnsubConversations=null;}
 stopAdminUnreadListeners();
 activeChatUid=null;
 studentChatInThread=false;
 studentUnreadCount=0;
 adminConversationRows=[];
}
function showAdminStudentListView(){
 if(!isAdmin(auth.currentUser)) return;
 if(chatUnsubMessages){chatUnsubMessages();chatUnsubMessages=null;}
 activeChatUid=null;
 closeMessageMenu();
 $("chatHeaderMenu")?.classList.add("hidden");
 $("chatBackBtn").classList.add("hidden");
 $("chatHeading").textContent="Student Messages";
 $("chatSubheading").textContent="Select a student to view messages";
 $("chatMenuBtn").classList.add("hidden");
 $("chatConversationList").classList.remove("hidden");
 $("chatConversationList").classList.add("full-list");
 $("chatMessages").classList.add("hidden");
 $("chatComposer").classList.add("hidden");
 $("chatNote").classList.add("hidden");
 renderAdminConversationList();
}
function showStudentEntryView(){
 if(isAdmin(auth.currentUser)) return;
 studentChatInThread=false;
 closeMessageMenu();
 $("chatHeaderMenu")?.classList.add("hidden");
 $("chatBackBtn").classList.add("hidden");
 $("chatMenuBtn").classList.add("hidden");
 $("chatHeading").textContent="Messages";
 $("chatSubheading").textContent="Tap Admin to read and reply";
 $("chatConversationList").classList.remove("hidden");
 $("chatConversationList").classList.add("full-list");
 $("chatMessages").classList.add("hidden");
 $("chatComposer").classList.add("hidden");
 $("chatNote").classList.add("hidden");
 renderStudentEntryList();
 $("chatConversationList").onclick=e=>{
  if(e.target.closest("[data-open-admin-thread]")) openStudentThreadView();
 };
}
function openStudentThreadView(){
 if(isAdmin(auth.currentUser)) return;
 studentChatInThread=true;
 closeMessageMenu();
 $("chatHeaderMenu")?.classList.add("hidden");
 $("chatBackBtn").classList.remove("hidden");
 $("chatMenuBtn").classList.remove("hidden");
 $("chatHeading").textContent="Ask the Admin";
 $("chatSubheading").textContent="Private conversation with the administrator";
 $("chatConversationList").classList.add("hidden");
 $("chatConversationList").classList.remove("full-list");
 $("chatMessages").classList.remove("hidden");
 $("chatComposer").classList.remove("hidden");
 $("chatNote").classList.remove("hidden");
 markAdminRepliesReadForStudent();
}
let latestStudentDocs=[];
function markAdminRepliesReadForStudent(){
 if(!chatIsOpen || !studentChatInThread || isAdmin(auth.currentUser)) return;
 latestStudentDocs.forEach(d=>{
  const m=d.data();
  if(m.senderRole==="admin" && !m.readByStudent){
   updateDoc(d.ref,{readByStudent:true}).catch(console.warn);
  }
 });
}
function openStudentChat(){
 if(chatUnsubMessages){chatUnsubMessages();chatUnsubMessages=null;}
 const uid=auth.currentUser.uid; activeChatUid=uid;
 const q=query(collection(db,"conversations",uid,"messages"),orderBy("createdAt","asc"),limit(200));
 chatUnsubMessages=onSnapshot(q,snap=>{
  latestStudentDocs=snap.docs;
  const msgs=snap.docs.map(d=>({id:d.id,...d.data()}));
  let unread=0;
  msgs.forEach(m=>{
   if(Array.isArray(m.hiddenFor)&&m.hiddenFor.includes(uid)) return;
   if(m.senderRole==="admin" && !m.readByStudent) unread++;
  });
  studentUnreadCount=unread;
  updateFloatingUnreadBadge(unread);
  if(!studentChatInThread) renderStudentEntryList();
  drawChatMessages(msgs,false);
  if(chatIsOpen && studentChatInThread){
   markAdminRepliesReadForStudent();
  }
 },e=>{$("chatMessages").innerHTML=`<p class="chat-empty">${safe(err(e))}</p>`;});
}
function loadAdminConversations(){
 if(!isAdmin(auth.currentUser)) return;
 if(chatUnsubConversations) chatUnsubConversations();
 const q=query(collection(db,"conversations"),orderBy("updatedAt","desc"),limit(200));
 chatUnsubConversations=onSnapshot(q,snap=>{
  const rows=snap.docs.map(d=>({id:d.id,...d.data()}));
  adminConversationRows=rows;
  syncAdminUnreadWatchers(rows);
  renderAdminConversationList();
 },e=>{$("chatConversationList").innerHTML=`<p class="chat-empty">${safe(err(e))}</p>`;});
 $("chatConversationList").onclick=e=>{
  const b=e.target.closest("[data-chat-uid]");if(!b)return;
  openAdminConversation(b.dataset.chatUid,b.querySelector("strong")?.textContent||"Student");
 };
}
function openAdminConversation(uid,name){
 if(!isAdmin(auth.currentUser))return;
 if(chatUnsubMessages){chatUnsubMessages();chatUnsubMessages=null;}
 activeChatUid=uid;
 closeMessageMenu();
 $("chatHeaderMenu")?.classList.add("hidden");
 $("chatBackBtn").classList.remove("hidden");
 $("chatMenuBtn").classList.remove("hidden");
 $("chatHeading").textContent=name;
 $("chatSubheading").textContent="Private conversation";
 $("chatConversationList").classList.add("hidden");
 $("chatConversationList").classList.remove("full-list");
 $("chatMessages").classList.remove("hidden");
 $("chatComposer").classList.remove("hidden");
 $("chatNote").classList.add("hidden");
 $("chatMessages").innerHTML='<p class="chat-empty">Loading messages…</p>';
 const q=query(collection(db,"conversations",uid,"messages"),orderBy("createdAt","asc"),limit(200));
 chatUnsubMessages=onSnapshot(q,snap=>{
  const msgs=snap.docs.map(d=>({id:d.id,...d.data()}));
  drawChatMessages(msgs,true);
  snap.docs.forEach(d=>{const m=d.data();if(m.senderRole==="student"&&!m.readByAdmin)updateDoc(d.ref,{readByAdmin:true}).catch(console.warn);});
 },e=>{$("chatMessages").innerHTML=`<p class="chat-empty">${safe(err(e))}</p>`;});
}
function drawChatMessages(msgs,admin){
 const box=$("chatMessages"), currentUid=auth.currentUser?.uid;
 const visible=msgs.filter(m=>!Array.isArray(m.hiddenFor)||!m.hiddenFor.includes(currentUid));
 box.innerHTML=visible.length?visible.map(m=>{
  const mine=admin?m.senderRole==="admin":m.senderRole==="student";
  const time=m.createdAt?.toDate?.().toLocaleString?.()||"";
  const ticks=admin?(m.senderRole==="admin"
    ?(m.readByStudent?"<span class='chat-ticks read'>✓✓</span>":"<span class='chat-ticks'>✓</span>")
    :(m.readByAdmin?"<span class='chat-ticks read'>✓✓</span>":"")):"";
  const blueDeleted=admin&&m.studentDeletedForMe;
  const edited=(admin&&m.editedAt)?" · Edited":"";
  return `<article class="chat-bubble ${mine?"mine":"theirs"} ${blueDeleted?"student-deleted-blue":""}" data-message-id="${safe(m.id)}" data-sender-uid="${safe(m.senderUid)}" data-message-text="${safe(m.text)}"><div>${safe(m.text)}</div><small>${safe(time)}${edited} ${ticks}</small></article>`;
 }).join(""):'<p class="chat-empty">No messages yet. Start the conversation below.</p>';
 box.scrollTop=box.scrollHeight;
}
function closeMessageMenu(){
 const menu=document.getElementById("chatActionMenu");
 if(menu) menu.remove();
}
function showMessageMenu(messageId,senderUid,messageText,x,y){
 closeMessageMenu();
 const admin=isAdmin(auth.currentUser), own=senderUid===auth.currentUser?.uid;
 const menu=document.createElement("div");
 menu.id="chatActionMenu"; menu.className="chat-action-menu";
 const options=[];
 options.push(`<button type="button" data-message-action="hide">Delete for me</button>`);
 if(admin){
  options.push(`<button type="button" data-message-action="everyone" class="menu-danger">Delete for everyone</button>`);
  options.push(`<button type="button" data-message-action="edit">Edit message</button>`);
 }else if(own){
  options.push(`<button type="button" data-message-action="edit">Edit message</button>`);
 }
 menu.innerHTML=options.join("");
 document.body.appendChild(menu);
 const left=Math.max(8,Math.min(x,window.innerWidth-190));
 const top=Math.max(8,Math.min(y,window.innerHeight-menu.offsetHeight-8));
 menu.style.left=left+"px"; menu.style.top=top+"px";
 menu.addEventListener("click",async e=>{
  const action=e.target.closest("[data-message-action]")?.dataset.messageAction;
  if(!action)return;
  closeMessageMenu();
  const uid=activeChatUid;
  const ref=doc(db,"conversations",uid,"messages",messageId);
  try{
   if(action==="hide"){
    const patch={hiddenFor:arrayUnion(auth.currentUser.uid)};
    if(!admin) patch.studentDeletedForMe=true;
    await updateDoc(ref,patch);
   }else if(action==="everyone"&&admin){
    if(confirm("Delete this message for everyone?")) await deleteDoc(ref);
   }else if(action==="edit"&&(admin||own)){
    const next=prompt("Edit message:",messageText);
    if(next===null)return;
    const value=next.trim();
    if(!value)return notice("Message cannot be empty.",true);
    if(value.length>2000)return notice("Message must be 2000 characters or fewer.",true);
    await updateDoc(ref,{text:value,editedAt:serverTimestamp()});
   }
  }catch(ex){notice("Message action failed: "+err(ex),true);}
 });
}
async function clearChatForMe(){
 const user=auth.currentUser, uid=isAdmin(user)?activeChatUid:user?.uid;
 if(!user||!uid)return notice("Choose a student conversation first.",true);
 if(!confirm("Clear this entire chat only for you? The other person will still see their messages."))return;
 try{
  const snap=await getDocs(query(collection(db,"conversations",uid,"messages"),orderBy("createdAt","asc")));
  const docs=snap.docs;
  for(let i=0;i<docs.length;i+=20){
   const batch=docs.slice(i,i+20).map(d=>{
    const patch={hiddenFor:arrayUnion(user.uid)};
    if(!isAdmin(user))patch.studentDeletedForMe=true;
    return updateDoc(d.ref,patch);
   });
   await Promise.all(batch);
  }
  notice("Chat cleared for you.");
 }catch(ex){notice("Chat could not be cleared: "+err(ex),true);}
}
async function sendChatMessage(e){
 e.preventDefault();
 const user=auth.currentUser, textValue=$("chatInput").value.trim();
 if(!user||!textValue||textValue.length>2000)return;
 const admin=isAdmin(user), uid=admin?activeChatUid:user.uid;
 if(!uid){notice("Choose a student conversation first.",true);return;}
 const btn=$("chatSend");btn.disabled=true;btn.textContent="Sending…";
 try{
  let student=admin?cachedStudents.find(s=>s.uid===uid):profile;
  if(!student && admin) student=await getProfile(uid);
  const msgRef=collection(db,"conversations",uid,"messages");
  await addDoc(msgRef,{text:textValue,senderUid:user.uid,senderRole:admin?"admin":"student",createdAt:serverTimestamp(),readByAdmin:false,readByStudent:false});
  await setDoc(doc(db,"conversations",uid),{
   studentUid:uid,studentName:student?.name||"Student",studentEmail:student?.email||"",
   lastMessage:textValue,lastSenderRole:admin?"admin":"student",updatedAt:serverTimestamp()
  },{merge:true});
  $("chatInput").value="";
 }catch(ex){notice("Message could not be sent: "+err(ex),true);}
 finally{btn.disabled=false;btn.textContent="Send";}
}
function setupChatForUser(user){
 ensureChatUI();
 stopChatListeners();
 updateFloatingUnreadBadge(0);
 $("chatLauncher").classList.toggle("hidden",!user || !isAdmin(user));
 if(!user){toggleChat(false);return;}
 if(isAdmin(user)){
  showAdminStudentListView();
  loadAdminConversations();
 }else{
  openStudentChat();
  if(chatIsOpen){
   if(studentUnreadCount>0) showStudentEntryView();
   else openStudentThreadView();
  }
 }
}
document.addEventListener("visibilitychange",()=>{
 if(document.visibilityState==="visible"&&auth.currentUser&&!isAdmin(auth.currentUser)&&chatIsOpen&&studentChatInThread){
  markAdminRepliesReadForStudent();
 }
});

onAuthStateChanged(auth,async user=>{
 if(!user){
   if(unsubAnnouncements){unsubAnnouncements();unsubAnnouncements=null;}
   latestAnnouncements=[];
   updateNotifBadge(0);
   closeFloatingMusicPlayer();
   setupChatForUser(null);
   stopPresence();
   if(presenceRefreshTimer){clearInterval(presenceRefreshTimer);presenceRefreshTimer=null;}
   showView("authView");
   showForm("loginForm");
   return;
 }
 try{
   startNotificationsListener();
   if(isAdmin(user)){
     setupChatForUser(user);
     stopPresence();
     await renderAdmin();
     if(presenceRefreshTimer)clearInterval(presenceRefreshTimer);
     presenceRefreshTimer=setInterval(()=>renderAdmin().catch(console.warn),60000);
     return;
   }
   if(presenceRefreshTimer){clearInterval(presenceRefreshTimer);presenceRefreshTimer=null;}
   const p=await getProfile(user.uid);
   if(!p||p.role!=="student"||p.status!=="approved"){
     setupChatForUser(null);
     await signOut(auth);
     showView("authView");
     showForm("loginForm");
     notice(p?.status==="pending"?"Your registration is awaiting administrator approval.":"Account profile not found. Contact the administrator.",true);
     return;
   }
   setupChatForUser(user);
   startPresence(user,p);
   await renderStudent(p);
 }catch(ex){
   setupChatForUser(null);
   await signOut(auth);
   showView("authView");
   showForm("loginForm");
   notice(err(ex),true);
 }
});
