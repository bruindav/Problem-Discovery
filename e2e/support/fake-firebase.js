// fix-33: nep-Firebase voor de Playwright-tests (alleen in de testomgeving, nooit in de app geladen).
export const store = (window.__store = window.__store || new Map());
const listeners = (window.__listeners = window.__listeners || []);
let n = 0;
export function initializeApp(c){ return {c}; }
export function getAuth(){ const u={uid:"u1",email:"dave@test.nl",displayName:"Dave Test",photoURL:"",getIdToken:async()=>"tok"}; return {currentUser:u,_u:u}; }
export class GoogleAuthProvider{ setCustomParameters(){} }
export async function signInWithPopup(){}
export async function signOut(){}
export function onAuthStateChanged(a,cb){ setTimeout(()=>cb(a._u),0); return ()=>{}; }
export function getFirestore(){ return {}; }
const key = parts => parts.join("/");
export function collection(db,...p){ return {kind:"col",path:key(p)}; }
export function doc(db,...p){ return {kind:"doc",path:key(p), id:p[p.length-1]}; }
export function query(c){ return c; }
export function orderBy(){ return null; } export function where(){ return null; }
export function serverTimestamp(){ return new Date().toISOString(); }
export function increment(v){ return {__inc:v}; }
function docsOf(colPath){ const out=[]; for (const [k,v] of store){ const rest=k.slice(colPath.length+1); if (k.startsWith(colPath+"/") && !rest.includes("/")) out.push({id:rest, data:()=>JSON.parse(JSON.stringify(v)), ref:{kind:"doc",path:k,id:rest}}); } return out; }
function notify(){ listeners.forEach(l=>l()); }
export function onSnapshot(ref,cb,err){ const run=()=>{ if(ref.kind==="col") cb({docs:docsOf(ref.path)}); else { const v=store.get(ref.path); cb({exists:()=>!!v,id:ref.id,data:()=>v}); } }; listeners.push(run); setTimeout(run,0); return ()=>{ const i=listeners.indexOf(run); if(i>=0) listeners.splice(i,1); }; }
export async function getDocs(ref){ return {docs:docsOf(ref.path)}; }
export async function addDoc(c,data){ const id="d"+(++n); store.set(c.path+"/"+id, JSON.parse(JSON.stringify(data))); notify(); return {id}; }
export async function setDoc(d,data){ store.set(d.path, JSON.parse(JSON.stringify(data))); notify(); }
export async function updateDoc(d,data){ const cur=store.get(d.path)||{}; for(const [k,v] of Object.entries(data)){ const ks=k.split("."); let o=cur; for(let i=0;i<ks.length-1;i++){ o[ks[i]]=o[ks[i]]||{}; o=o[ks[i]]; } const last=ks[ks.length-1]; o[last]= v&&v.__inc!==undefined ? (o[last]||0)+v.__inc : v; } store.set(d.path,cur); notify(); }
export async function deleteDoc(d){ store.delete(d.path); notify(); }
