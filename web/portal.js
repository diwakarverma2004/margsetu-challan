"use strict";

const el = id => document.getElementById(id);
const local = location.protocol === "file:" ||
  (["localhost", "127.0.0.1"].includes(location.hostname) && location.port !== "4280");
const demoId = "00000000000000000000000000000001";
const ledgerKey = "margsetu.records.v1";
const rates = {"Helmet violation": 500, "Signal violation": 1000, "Parking violation": 200};
const money = amount => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0
}).format(amount);
const desk = el("desk");

el("mode").textContent = local ? "Local demonstration" : "Azure portal";

function notice(message) {
  el("notice").textContent = message;
}

async function api(path, options = {}) {
  const session = sessionStorage.getItem("margsetu.session");
  const headers = new Headers(options.headers || {});
  if (session) headers.set("Authorization", "Bearer " + session);
  const response = await fetch("/api/" + path, {cache: "no-store", ...options, headers});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Service unavailable. Check the Azure app settings.");
  }
  return data;
}

async function endSession() {
  if (local) {
    sessionStorage.removeItem("margsetu.demo.role");
  } else {
    try {
      sessionStorage.removeItem("margsetu.session");
      await api("logout", {method: "POST"});
    } catch (error) {
      notice(error.message);
      return;
    }
  }
  desk.hidden = true;
  desk.replaceChildren();
  notice("Signed out.");
  el("citizen").focus();
}

function panel(title) {
  desk.hidden = false;
  desk.innerHTML = '<div class="session"><h2></h2><button class="plain" id="leave">Sign out</button></div><div id="body"></div>';
  desk.querySelector("h2").textContent = title;
  el("leave").onclick = endSession;
  desk.focus();
}

function showLogin(role, register = false) {
  notice("");
  const officer = role === "officer";
  panel(register ? "Create citizen account" : officer ? "Traffic officer login" : "Citizen login");
  el("leave").textContent = "Back";
  el("leave").onclick = () => {
    desk.hidden = true;
    el(role).focus();
  };
  el("body").innerHTML = '<p class="hint" id="login-note"></p><form id="login-form"><div class="fields"><label>Email address<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" minlength="8" maxlength="128" autocomplete="current-password" required></label></div><button id="submit-login"></button></form><p id="register-link"></p>';
  el("login-note").textContent = local
    ? officer ? "Demo officer: officer@demo.local / OfficerDemo123" : "Demo citizen: citizen@demo.local / CitizenDemo123"
    : officer ? "Use the officer email and password set by the project administrator." : "Use your citizen account to view your challans.";
  el("submit-login").textContent = register ? "Create account" : "Sign in";
  if (register) {
    el("login-form").elements.password.autocomplete = "new-password";
    el("register-link").innerHTML = '<button type="button" class="plain" id="switch-form">Already have an account? Sign in</button>';
    el("switch-form").onclick = () => showLogin("citizen");
  } else if (!officer) {
    el("register-link").innerHTML = '<button type="button" class="plain" id="switch-form">Create citizen account</button>';
    el("switch-form").onclick = () => showLogin("citizen", true);
  }
  el("login-form").onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = el("submit-login");
    const email = form.elements.email.value.trim().toLowerCase();
    const password = form.elements.password.value;
    button.disabled = true;
    notice("");
    try {
      if (local) {
        if (register) throw new Error("Citizen registration is available after Azure deployment. Use the demo account here.");
        const expected = officer
          ? ["officer@demo.local", "OfficerDemo123"]
          : ["citizen@demo.local", "CitizenDemo123"];
        if (email !== expected[0] || password !== expected[1]) throw new Error("Demo email or password is incorrect.");
        sessionStorage.setItem("margsetu.demo.role", role);
      } else {
        const result = await api(register ? "register" : "login", {
          method: "POST", headers: {"Content-Type": "application/json"},
          body: JSON.stringify({email, password})
        });
        if (result.role !== role) throw new Error("This account belongs to the " + result.role + " workspace.");
        if (!result.session) throw new Error("Sign-in session was not created. Please try again.");
        sessionStorage.setItem("margsetu.session", result.session);
      }
      await enter(role);
    } catch (error) {
      notice(error.message);
    } finally {
      button.disabled = false;
    }
  };
}

function renderRecords(data) {
  panel("My challans");
  el("body").innerHTML = '<p>Your citizen portal ID<br><code id="uid"></code></p><p class="hint">Share this ID with the issuing officer.</p><h3 id="total"></h3><div id="list"></div>';
  el("uid").textContent = data.citizen;
  el("total").textContent = data.records.length + " notice" + (data.records.length === 1 ? "" : "s") +
    " · " + money(data.records.reduce((sum, row) => sum + row.amount, 0));
  if (!data.records.length) el("list").textContent = "No challans have been issued to this account.";
  for (const record of data.records) {
    const row = document.createElement("div");
    row.className = "record";
    row.innerHTML = "<b></b><strong></strong><div></div><small></small>";
    row.children[0].textContent = money(record.amount);
    row.children[1].textContent = record.violation;
    row.children[2].textContent = record.vehicle + " · " + record.location + " · " + new Date(record.issued).toLocaleString();
    row.children[3].textContent = "Notice " + record.reference;
    el("list").append(row);
  }
}

function showOfficer() {
  panel("Issue a challan");
  el("body").innerHTML = '<form id="issueform"><div class="fields"><label>Citizen portal ID<input name="citizen" required minlength="32" maxlength="32" pattern="[a-f0-9]{32}" placeholder="32-character citizen ID"></label><label>Vehicle registration<input name="vehicle" required minlength="4" maxlength="16" placeholder="DL 01 AB 1234"></label><label>Violation<select name="violation"></select></label><label>Location<input name="location" required minlength="2" maxlength="100" placeholder="Junction or road name"></label></div><p id="rate"></p><button>Issue challan</button></form>';
  const form = el("issueform");
  const fields = form.elements;
  if (local) fields.citizen.value = demoId;
  Object.keys(rates).forEach(value => fields.violation.add(new Option(value, value)));
  const updateRate = () => el("rate").textContent = "Sample fine amount · " + money(rates[fields.violation.value]);
  fields.violation.onchange = updateRate;
  updateRate();
  let reference = crypto.randomUUID();
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector("button");
    const record = {...Object.fromEntries(new FormData(form)), reference};
    button.disabled = true;
    try {
      if (!/^[A-Z0-9 -]{4,16}$/i.test(record.vehicle.trim()) || record.location.trim().length < 2) {
        throw new Error("Check the vehicle registration and location.");
      }
      if (local) {
        if (record.citizen !== demoId) throw new Error("Use the sample citizen ID in the local demonstration.");
        const rows = JSON.parse(localStorage.getItem(ledgerKey) || "[]");
        rows.unshift({...record, vehicle: record.vehicle.toUpperCase(), amount: rates[record.violation], issued: new Date().toISOString()});
        localStorage.setItem(ledgerKey, JSON.stringify(rows));
      } else {
        await api("issue", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(record)});
      }
      notice("Challan issued. Notice " + reference + " is now available in the citizen workspace.");
      reference = crypto.randomUUID();
      form.reset();
      if (local) fields.citizen.value = demoId;
      updateRate();
    } catch (error) {
      notice(error.message);
    } finally {
      button.disabled = false;
    }
  };
}

async function enter(role) {
  const session = local
    ? {authenticated: Boolean(sessionStorage.getItem("margsetu.demo.role")), role: sessionStorage.getItem("margsetu.demo.role")}
    : await api("me");
  if (!session.authenticated || session.role !== role) {
    showLogin(role);
    return;
  }
  notice("");
  if (role === "officer") {
    showOfficer();
  } else {
    const data = local
      ? {citizen: demoId, records: JSON.parse(localStorage.getItem(ledgerKey) || "[]")}
      : await api("records");
    renderRecords(data);
  }
}

for (const role of ["citizen", "officer"]) {
  el(role).onclick = () => showLogin(role);
}
