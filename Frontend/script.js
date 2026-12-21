function updateClock() {
  const now = new Date();

  document.getElementById("clock").textContent =
    now.toLocaleTimeString();

  document.getElementById("date").textContent =
    now.toLocaleDateString();
}

updateClock();
setInterval(updateClock, 1000);

const activateButton = document.getElementById("activate");
const statusText = document.getElementById("status");

activateButton.addEventListener("click", () => {
  statusText.textContent = "SYSTEM ACTIVATED";

  activateButton.textContent = "SYSTEM ACTIVE";

  activateButton.disabled = true;
});

console.log("J.A.R.V.I.S SYSTEM ONLINE");
