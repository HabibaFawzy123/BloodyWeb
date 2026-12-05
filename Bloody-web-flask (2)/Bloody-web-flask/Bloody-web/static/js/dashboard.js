var role = document.body.getAttribute("data-role");

function showToast(message) {
  var toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(function () {
    toast.classList.remove("show");
  }, 2600);
}

function sendJson(url, data) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  }).then(function (res) {
    return res.json().then(function (body) {
      return { ok: res.ok, status: res.status, body: body };
    });
  });
}

// لو الـ session خلصت نرجع لصفحة الدخول
function handleResult(result, okMessage) {
  if (result.status == 401) {
    window.location.href = "/";
    return false;
  }
  if (result.ok) {
    showToast(okMessage);
    return true;
  }
  showToast(result.body.error);
  return false;
}

var typesFilled = false;

function fillTypeSelects(items) {
  if (typesFilled) {
    return;
  }
  typesFilled = true;

  var selects = [document.getElementById("updateType"), document.getElementById("transferType")];
  for (var i = 0; i < selects.length; i++) {
    for (var j = 0; j < items.length; j++) {
      var option = document.createElement("option");
      option.value = items[j].type_id;
      option.textContent = items[j].type_name;
      selects[i].appendChild(option);
    }
  }
}

function renderStock(data) {
  var container = document.getElementById("stockSections");
  container.innerHTML = "";

  for (var i = 0; i < data.sections.length; i++) {
    var section = data.sections[i];

    var panel = document.createElement("section");
    panel.className = "panel";

    var title = document.createElement("h2");
    title.innerHTML = '<i class="fa-solid fa-warehouse"></i> ';
    title.appendChild(document.createTextNode(section.title));
    panel.appendChild(title);

    var grid = document.createElement("div");
    grid.className = "grid";

    for (var j = 0; j < section.items.length; j++) {
      var item = section.items[j];
      var card = document.createElement("div");
      card.className = "type-card";
      if (item.quantity == 0) {
        card.classList.add("empty");
      }

      var type = document.createElement("div");
      type.className = "type";
      type.textContent = item.type_name;

      var qty = document.createElement("div");
      qty.className = "qty";
      qty.textContent = item.quantity;

      var unit = document.createElement("small");
      unit.textContent = "units";

      card.appendChild(type);
      card.appendChild(qty);
      card.appendChild(unit);
      grid.appendChild(card);
    }

    panel.appendChild(grid);
    container.appendChild(panel);
  }

  fillTypeSelects(data.sections[0].items);
}

function loadStock() {
  fetch("/api/stock").then(function (res) {
    if (res.status == 401) {
      window.location.href = "/";
      return null;
    }
    return res.json();
  }).then(function (data) {
    if (data) {
      renderStock(data);
    }
  });
}

function loadHospitals() {
  fetch("/api/hospitals").then(function (res) {
    return res.json();
  }).then(function (hospitals) {
    var select = document.getElementById("transferHospital");
    for (var i = 0; i < hospitals.length; i++) {
      var option = document.createElement("option");
      option.value = hospitals[i].hospital_id;
      option.textContent = hospitals[i].hospital_name + " (" + hospitals[i].city + ")";
      select.appendChild(option);
    }
  });
}

// ---- أي الأقسام تظهر حسب نوع الحساب ----
if (role == "Bank_Staff" || role == "Hospital_Staff") {
  document.getElementById("updatePanel").hidden = false;
}

if (role == "Bank_Staff") {
  document.getElementById("transferPanel").hidden = false;
  loadHospitals();
}

// ---- زيادة / نقص المخزون ----
var updateForm = document.getElementById("updateForm");
var clickedSign = 1;

var updateButtons = updateForm.querySelectorAll("button");
for (var b = 0; b < updateButtons.length; b++) {
  updateButtons[b].onclick = function () {
    clickedSign = parseInt(this.getAttribute("data-sign"));
  };
}

updateForm.onsubmit = function (event) {
  event.preventDefault();

  var amount = parseInt(document.getElementById("updateAmount").value);

  sendJson("/api/stock/update", {
    type_id: document.getElementById("updateType").value,
    change: amount * clickedSign
  }).then(function (result) {
    if (handleResult(result, "Stock updated")) {
      updateForm.reset();
      loadStock();
    }
  });
};

// ---- تحويل دم لمستشفى ----
document.getElementById("transferForm").onsubmit = function (event) {
  event.preventDefault();

  sendJson("/api/transfer", {
    hospital_id: document.getElementById("transferHospital").value,
    type_id: document.getElementById("transferType").value,
    quantity: document.getElementById("transferQty").value
  }).then(function (result) {
    if (handleResult(result, "Blood sent to the hospital")) {
      document.getElementById("transferQty").value = "";
      loadStock();
    }
  });
};

// ---- Logout ----
document.getElementById("logoutBtn").onclick = function () {
  sendJson("/logout", {}).then(function () {
    window.location.href = "/";
  });
};

loadStock();
