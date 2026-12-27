"use strict";
const el = (id) => document.getElementById(id);
const storageKey = "vasundhara-reset";
const hex = (bytes) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
let ticket;
async function displayTicket(data) {
  const { email, issued, nonce } = data;
  const expires = new Date(issued + 1800000);
  if (Date.now() >= expires.getTime()) {
    sessionStorage.removeItem(storageKey);
    el("status").textContent = "Approval expired. Please start again.";
    return;
  }
  const input = JSON.stringify(["admin-reset-v1", email, issued, nonce]);
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );
  ticket = data;
  sessionStorage.setItem(storageKey, JSON.stringify(data));
  el("account").textContent = email;
  el("expires").textContent = expires.toLocaleTimeString();
  el("approval").textContent = hex(new Uint8Array(hash));
  el("start").hidden = true;
  el("pending").hidden = false;
  el("status").textContent = "";
}
el("start").onsubmit = async (e) => {
  e.preventDefault();
  try {
    await displayTicket({
      email: el("email").value.trim().toLowerCase(),
      issued: Date.now(),
      nonce: hex(crypto.getRandomValues(new Uint8Array(32))),
    });
  } catch {
    el("status").textContent =
      "Use HTTPS and allow session storage to start recovery.";
  }
};
el("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(el("approval").textContent);
    el("copy").textContent = "Copied";
  } catch {
    el("status").textContent = "Select and copy the approval value manually.";
  }
};
el("cancel").onclick = () => {
  sessionStorage.removeItem(storageKey);
  location.reload();
};
el("reset").onsubmit = async (e) => {
  e.preventDefault();
  const password = el("password").value;
  if (password !== el("repeat").value) {
    el("status").textContent = "Passwords do not match.";
    return;
  }
  const button = el("reset").querySelector("button");
  button.disabled = true;
  try {
    const res = await fetch("/api/admin-reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...ticket, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      el("status").textContent = data.message;
      return;
    }
    el("reset").reset();
    el("pending").hidden = true;
    sessionStorage.removeItem(storageKey);
    ticket = null;
    for (const k of ["token", "user", "role"]) localStorage.removeItem(k);
    el("status").textContent =
      "Password changed. Remove ADMIN_RESET_APPROVAL from Netlify and redeploy. Sign in with your new password.";
  } catch {
    el("status").textContent =
      "Could not confirm the reset. Try signing in before retrying.";
  } finally {
    button.disabled = false;
  }
};
if (sessionStorage.getItem(storageKey))
  displayTicket(JSON.parse(sessionStorage.getItem(storageKey)));
