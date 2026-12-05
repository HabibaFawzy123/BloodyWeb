// Find the page elements used by the JavaScript below.
var bloodCards = document.querySelectorAll(".inventory-item");
var homeDonorTable = document.getElementById("homeDonors");
var directoryDonorTable = document.getElementById("donorDirectory");
var requestRows = document.getElementById("requestRows");
var requestMessage = document.getElementById("requestMessage");
var donorForm = document.getElementById("donorForm");
var donorNameInput = document.getElementById("donorName");
var donorPhoneInput = document.getElementById("donorPhone");
var stockDialog = document.getElementById("stockDialog");
var bloodTypeInput = document.getElementById("stockBloodType");
var unitsInput = document.getElementById("stockUnits");

// Donor table helpers
function findBloodCard(bloodType) {
  for (var i = 0; i < bloodCards.length; i++) {
    if (bloodCards[i].getAttribute("data-blood-type") === bloodType) {
      return bloodCards[i];
    }
  }

  return null;
}

function addDonorRow(table, donor, includeId) {
  var emptyState = table.querySelector("[data-empty-state]");
  if (emptyState) {
    emptyState.remove();
  }

  var row = document.createElement("tr");

  if (includeId) {
    var idCell = document.createElement("td");
    idCell.textContent = donor.id;
    row.appendChild(idCell);
  }

  var nameCell = document.createElement("td");
  nameCell.textContent = donor.name;
  row.appendChild(nameCell);

  var phoneCell = document.createElement("td");
  phoneCell.textContent = donor.phone;
  row.appendChild(phoneCell);

  if (includeId) {
    var actionCell = document.createElement("td");
    var removeButton = document.createElement("button");
    removeButton.className = "btn btn-outline-danger btn-sm";
    removeButton.type = "button";
    removeButton.setAttribute("data-remove-donor", "");
    removeButton.textContent = "Remove";
    actionCell.appendChild(removeButton);
    row.appendChild(actionCell);
  }

  row.setAttribute("data-donor-id", donor.id);
  table.appendChild(row);
}

function showEmptyDonorTables() {
  if (homeDonorTable.querySelectorAll("tr").length === 0) {
    var homeEmptyRow = document.createElement("tr");
    var homeEmptyCell = document.createElement("td");
    homeEmptyCell.colSpan = 2;
    homeEmptyCell.textContent = "No donors registered yet.";
    homeEmptyRow.setAttribute("data-empty-state", "");
    homeEmptyRow.appendChild(homeEmptyCell);
    homeDonorTable.appendChild(homeEmptyRow);
  }

  if (directoryDonorTable.querySelectorAll("tr").length === 0) {
    var directoryEmptyRow = document.createElement("tr");
    var directoryEmptyCell = document.createElement("td");
    directoryEmptyCell.colSpan = 4;
    directoryEmptyCell.textContent = "No donors registered yet.";
    directoryEmptyRow.setAttribute("data-empty-state", "");
    directoryEmptyRow.appendChild(directoryEmptyCell);
    directoryDonorTable.appendChild(directoryEmptyRow);
  }
}

// Read donor records saved in this browser.
function loadSavedDonors() {
  try {
    var savedDonors = localStorage.getItem("donorList");
    if (savedDonors === null) {
      return;
    }

    var donors = JSON.parse(savedDonors);
    if (!Array.isArray(donors)) {
      throw new Error("Saved donor data is not a list.");
    }

    for (var i = 0; i < donors.length; i++) {
      addDonorRow(homeDonorTable, donors[i], false);
      addDonorRow(directoryDonorTable, donors[i], true);
    }
  } catch (error) {
    console.error("Could not load saved donors.", error);
    showMessage("Could not load saved donors.", true);
  }
}

// Update stock totals and the low-stock messages.
function updateSummary() {
  var totalUnits = 0;
  var lowestType = "";
  var lowestAmount = null;

  for (var i = 0; i < bloodCards.length; i++) {
    var card = bloodCards[i];
    var units = Number(card.querySelector("[data-units]").textContent);
    var warning = card.querySelector(".fa-triangle-exclamation");

    totalUnits = totalUnits + units;

    if (units <= 50) {
      card.classList.add("low-stock");
      warning.hidden = false;

      if (lowestAmount === null || units < lowestAmount) {
        lowestAmount = units;
        lowestType = card.getAttribute("data-blood-type");
      }
    } else {
      card.classList.remove("low-stock");
      warning.hidden = true;
    }

    var inventoryRow = document.querySelector(
      '.inventory-row[data-blood-type="' + card.getAttribute("data-blood-type") + '"]'
    );
    if (inventoryRow) {
      inventoryRow.querySelector("[data-units]").textContent = units;
      var status = inventoryRow.querySelector("[data-status]");

      if (units <= 50) {
        status.className = "badge bg-danger";
        status.textContent = "Low stock";
      } else {
        status.className = "badge bg-success";
        status.textContent = "Available";
      }
    }
  }

  document.getElementById("totalUnits").textContent = totalUnits;
  var donorCount = homeDonorTable.querySelectorAll("tr:not([data-empty-state])").length;
  document.getElementById("donorCount").textContent = donorCount;
  document.getElementById("donorPageCount").textContent = donorCount;
  document.getElementById("inventoryTotal").textContent = totalUnits;

  if (lowestType === "") {
    document.getElementById("lowStockSummary").textContent = "No low stock";
    document.getElementById("inventoryLow").textContent = "No low stock";
  } else {
    var lowestStock = lowestType + " (" + lowestAmount + " units)";
    document.getElementById("lowStockSummary").textContent = lowestStock;
    document.getElementById("inventoryLow").textContent = lowestStock;
  }
}

// Build and display the hospital requests table.
function renderRequests(requests) {
  requestRows.textContent = "";
  var pendingCount = 0;

  for (var i = 0; i < requests.length; i++) {
    var request = requests[i];
    var row = document.createElement("tr");
    var hospitalCell = document.createElement("td");
    hospitalCell.className = "request-hospital-cell";
    var hospitalName = document.createElement("strong");
    hospitalName.textContent = request.hospitalName;
    hospitalCell.appendChild(hospitalName);

    var phone = document.createElement("small");
    phone.className = "request-phone";
    phone.textContent = request.contactPhone;
    hospitalCell.appendChild(phone);

    if (request.notes) {
      var notes = document.createElement("small");
      notes.className = "request-note";
      notes.textContent = request.notes;
      hospitalCell.appendChild(notes);
    }

    row.appendChild(hospitalCell);
    appendRequestCell(row, request.contactPhone);

    var bloodTypeCell = document.createElement("td");
    var bloodType = document.createElement("span");
    bloodType.className = "request-blood-type";
    bloodType.textContent = request.bloodType;
    bloodTypeCell.appendChild(bloodType);
    row.appendChild(bloodTypeCell);

    var unitsCell = document.createElement("td");
    unitsCell.className = "request-units";
    unitsCell.textContent = request.units;
    row.appendChild(unitsCell);

    var urgencyCell = document.createElement("td");
    var urgency = document.createElement("span");
    urgency.className = "request-urgency request-urgency-" + request.urgency;
    urgency.textContent = request.urgency;
    urgencyCell.appendChild(urgency);
    row.appendChild(urgencyCell);

    appendRequestCell(row, new Date(request.createdAt).toLocaleString());

    var statusCell = document.createElement("td");
    var status = document.createElement("span");
    status.className = "request-status-badge status-" + request.status;
    status.textContent = request.status;
    statusCell.appendChild(status);
    row.appendChild(statusCell);

    var actionCell = document.createElement("td");
    if (request.status === "pending") {
      pendingCount++;
      actionCell.appendChild(createRequestAction("Accept", "accepted", request.id));
      actionCell.appendChild(createRequestAction("Decline", "rejected", request.id));
    } else {
      actionCell.textContent = "-";
    }
    row.appendChild(actionCell);
    requestRows.appendChild(row);
  }

  if (requests.length === 0) {
    var emptyRow = document.createElement("tr");
    var emptyCell = document.createElement("td");
    emptyCell.colSpan = 8;
    emptyCell.className = "request-empty-cell";
    var emptyState = document.createElement("div");
    emptyState.className = "request-empty-state";
    var emptyIcon = document.createElement("i");
    emptyIcon.className = "fa-solid fa-inbox";
    emptyIcon.setAttribute("aria-hidden", "true");
    var emptyText = document.createElement("span");
    emptyText.textContent = "No hospital requests yet.";
    emptyState.appendChild(emptyIcon);
    emptyState.appendChild(emptyText);
    emptyCell.appendChild(emptyState);
    emptyRow.appendChild(emptyCell);
    requestRows.appendChild(emptyRow);
  }

  document.getElementById("pendingRequestCount").textContent = pendingCount;
  document.getElementById("allRequestCount").textContent = requests.length;
  document.getElementById("requestCountBadge").textContent = pendingCount;
}

// Create the cells and action buttons used in request rows.
function appendRequestCell(row, value) {
  var cell = document.createElement("td");
  cell.textContent = value;
  row.appendChild(cell);
}

function createRequestAction(label, status, requestId) {
  var button = document.createElement("button");
  button.className = status === "accepted"
    ? "btn btn-success btn-sm me-1"
    : "btn btn-outline-danger btn-sm";
  button.type = "button";
  button.setAttribute("data-request-action", status);
  button.setAttribute("data-request-id", requestId);
  button.textContent = label;
  return button;
}

// Read and display hospital requests saved in this browser.
function getSavedRequests() {
  var savedRequests = localStorage.getItem("bloodRequests");
  if (savedRequests === null) {
    return [];
  }

  var requests = JSON.parse(savedRequests);
  if (!Array.isArray(requests)) {
    throw new Error("Saved hospital requests are not a list.");
  }

  return requests;
}

function loadRequests() {
  try {
    renderRequests(getSavedRequests());
    requestMessage.textContent = "";
    requestMessage.className = "request-message";
  } catch (error) {
    console.error("Could not load hospital requests.", error);
    requestMessage.textContent = "Could not read saved requests from this browser.";
    requestMessage.className = "request-message text-danger";
  }
}

// Show a short success or error message.
function showMessage(text, isError) {
  var message = document.getElementById("toast");
  message.textContent = text;

  if (isError) {
    message.className = "toast-message alert alert-danger shadow show";
  } else {
    message.className = "toast-message alert alert-success shadow show";
  }

  setTimeout(function () {
    message.classList.remove("show");
  }, 2200);
}

// Load saved information when the page opens.
loadSavedDonors();
showEmptyDonorTables();
updateSummary();

document.getElementById("profileButton").onclick = function () {
  document.getElementById("profile-tab").click();
};

document.getElementById("viewAllDonors").onclick = function () {
  document.getElementById("donors-tab").click();
};

document.getElementById("heroManageDonors").onclick = function () {
  document.getElementById("donors-tab").click();
};

document.getElementById("heroViewInventory").onclick = function () {
  document.getElementById("inventory-tab").click();
};

// Remove a donor when its Remove button is clicked.
directoryDonorTable.addEventListener("click", function (event) {
  var removeButton = event.target.closest("[data-remove-donor]");
  if (!removeButton) {
    return;
  }

  if (!window.confirm("Remove this donor?")) {
    return;
  }

  var row = removeButton.closest("tr");
  var donorId = row.getAttribute("data-donor-id");

  try {
    var savedDonors = localStorage.getItem("donorList");
    var donors = savedDonors === null ? [] : JSON.parse(savedDonors);
    if (!Array.isArray(donors)) {
      throw new Error("Saved donor data is not a list.");
    }

    donors = donors.filter(function (donor) {
      return String(donor.id) !== donorId;
    });
    localStorage.setItem("donorList", JSON.stringify(donors));

    var donorRows = document.querySelectorAll('[data-donor-id="' + donorId + '"]');
    for (var i = 0; i < donorRows.length; i++) {
      donorRows[i].remove();
    }

    showEmptyDonorTables();
    updateSummary();
    showMessage("Donor removed.", false);
  } catch (error) {
    console.error("Could not remove donor.", error);
    showMessage("Could not remove donor.", true);
  }
});

// Refresh the requests list and handle Accept or Decline.
document.getElementById("refreshRequests").onclick = loadRequests;

requestRows.addEventListener("click", function (event) {
  var actionButton = event.target.closest("[data-request-action]");
  if (!actionButton) {
    return;
  }

  var requestId = actionButton.getAttribute("data-request-id");
  var status = actionButton.getAttribute("data-request-action");

  try {
    var requests = getSavedRequests();
    var request = requests.find(function (item) {
      return item.id === requestId;
    });
    if (!request || request.status !== "pending") {
      throw new Error("This request is not available for review.");
    }

    request.status = status;
    request.reviewedAt = new Date().toISOString();
    localStorage.setItem("bloodRequests", JSON.stringify(requests));
    loadRequests();
    showMessage(status === "accepted" ? "Request accepted." : "Request declined.", false);
  } catch (error) {
    console.error("Could not update request.", error);
    requestMessage.textContent = error.message || "Could not update the request.";
    requestMessage.className = "request-message text-danger";
  }
});

window.addEventListener("storage", function (event) {
  if (event.key === "bloodRequests" || event.key === null) {
    loadRequests();
  }
});

// Add a donor to the browser's saved donor list.
donorForm.onsubmit = function (event) {
  event.preventDefault();

  var donorName = donorNameInput.value.trim();
  var donorPhone = donorPhoneInput.value.trim();

  if (donorName === "") {
    donorNameInput.reportValidity();
    return;
  }

  var donors = [];

  try {
    var savedDonors = localStorage.getItem("donorList");
    if (savedDonors !== null) {
      donors = JSON.parse(savedDonors);
    }

    if (!Array.isArray(donors)) {
      throw new Error("Saved donor data is not a list.");
    }

    var nextDonorId = 1;
    for (var i = 0; i < donors.length; i++) {
      var currentId = Number(donors[i].id);
      if (currentId >= nextDonorId) {
        nextDonorId = currentId + 1;
      }
    }

    var newDonor = {
      id: nextDonorId,
      name: donorName,
      phone: donorPhone === "" ? "Not set" : donorPhone
    };

    donors.push(newDonor);
    localStorage.setItem("donorList", JSON.stringify(donors));

    addDonorRow(homeDonorTable, newDonor, false);
    addDonorRow(directoryDonorTable, newDonor, true);
    updateSummary();
    donorForm.reset();
    showMessage("Donor added.", false);
  } catch (error) {
    console.error("Could not save donor.", error);
    showMessage("Could not save donor.", true);
  }
};

// Open, close, and save changes from the stock dialog.
document.getElementById("openStockDialog").onclick = function () {
  var selectedCard = findBloodCard(bloodTypeInput.value);
  unitsInput.value = selectedCard.querySelector("[data-units]").textContent;
  stockDialog.showModal();
};

document.getElementById("closeStockDialog").onclick = function () {
  stockDialog.close();
};

document.getElementById("stockForm").onsubmit = function (event) {
  event.preventDefault();

  if (!unitsInput.reportValidity()) {
    return;
  }

  var selectedCard = findBloodCard(bloodTypeInput.value);
  try {
    localStorage.setItem("stock" + bloodTypeInput.value, unitsInput.value);
  } catch (error) {
    console.error("Could not save blood stock.", error);
    showMessage("Could not save the stock.", true);
    return;
  }

  selectedCard.querySelector("[data-units]").textContent = unitsInput.value;
  updateSummary();
  stockDialog.close();

  showMessage("Blood stock updated.", false);
};

loadRequests();
