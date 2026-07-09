// App shell: stage stepper (tabs) + view router.
import { renderFEMView } from "./femView.js";
import { renderCuttingView } from "./cuttingView.js";

const STAGES = [
  { id: "cutting", label: "Cutting Effects", render: renderCuttingView },
  { id: "fem", label: "FEM Simulation", render: renderFEMView },
];

const stepper = document.getElementById("stepper");
const view = document.getElementById("view");

let activeId = STAGES[0].id;

function selectStage(id) {
  activeId = id;
  // update tab states
  [...stepper.children].forEach((btn) => {
    const on = btn.dataset.id === id;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-selected", on ? "true" : "false");
    btn.tabIndex = on ? 0 : -1;
  });
  // render the view
  const stage = STAGES.find((s) => s.id === id);
  view.innerHTML = "";
  stage.render(view);
}

function buildStepper() {
  STAGES.forEach((stage) => {
    const btn = document.createElement("button");
    btn.className = "step";
    btn.dataset.id = stage.id;
    btn.setAttribute("role", "tab");
    btn.innerHTML = `<span>${stage.label}</span>`;
    btn.addEventListener("click", () => selectStage(stage.id));
    stepper.appendChild(btn);
  });
  stepper.setAttribute("role", "tablist");
}

buildStepper();
selectStage(activeId);
