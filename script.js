const expressionEl = document.getElementById("expression");
const resultEl = document.getElementById("result");
const historyList = document.getElementById("historyList");
const angleModeButton = document.getElementById("angleMode");
const memoryStatus = document.getElementById("memoryStatus");

let expression = "";
let lastAnswer = 0;
let memory = 0;
let angleMode = "DEG";

const unaryFunctions = {
  sin: (value) => Math.sin(toRadiansIfNeeded(value)),
  cos: (value) => Math.cos(toRadiansIfNeeded(value)),
  tan: (value) => Math.tan(toRadiansIfNeeded(value)),
  asin: (value) => fromRadiansIfNeeded(Math.asin(value)),
  acos: (value) => fromRadiansIfNeeded(Math.acos(value)),
  atan: (value) => fromRadiansIfNeeded(Math.atan(value)),
  sqrt: Math.sqrt,
  log: Math.log10,
  ln: Math.log,
  exp: Math.exp,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round
};

function toRadiansIfNeeded(value) {
  return angleMode === "DEG" ? value * Math.PI / 180 : value;
}

function fromRadiansIfNeeded(value) {
  return angleMode === "DEG" ? value * 180 / Math.PI : value;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) {
    throw new Error("Result is undefined");
  }

  if (Math.abs(value) < 1e-12) {
    return "0";
  }

  return Number(value.toPrecision(12)).toString();
}

function updateDisplay(preview = true) {
  expressionEl.textContent = expression || "0";

  if (!expression) {
    resultEl.textContent = "0";
    return;
  }

  if (!preview) {
    return;
  }

  try {
    resultEl.textContent = formatNumber(evaluateExpression(expression));
  } catch {
    resultEl.textContent = "";
  }
}

function updateMemoryStatus() {
  memoryStatus.textContent = `Memory: ${formatNumber(memory)}`;
}

function appendValue(value) {
  if (/^(pi|e|ans|\d|\.)$/.test(value) && /(pi|e|ans|\d|\)|!|%)$/.test(expression)) {
    expression += "*";
  }

  if (/^[a-z]+\(?$/.test(value) && /(\d|\)|!|%|pi|e|ans)$/.test(expression)) {
    expression += "*";
  }

  expression += value;
  updateDisplay();
}

function clearAll() {
  expression = "";
  updateDisplay();
}

function backspace() {
  expression = expression.slice(0, -1);
  updateDisplay();
}

function toggleSign() {
  if (!expression) {
    expression = "-";
  } else {
    expression = `-(${expression})`;
  }
  updateDisplay();
}

function calculate() {
  try {
    const value = evaluateExpression(expression || "0");
    const formatted = formatNumber(value);
    addHistory(expression || "0", formatted);
    expression = formatted;
    lastAnswer = value;
    resultEl.textContent = formatted;
    expressionEl.textContent = expression;
  } catch (error) {
    resultEl.textContent = error.message || "Invalid expression";
  }
}

function addHistory(originalExpression, result) {
  const item = document.createElement("li");
  item.innerHTML = `
    <div class="history-expression">${escapeHtml(originalExpression)}</div>
    <div class="history-result">${escapeHtml(result)}</div>
  `;
  item.addEventListener("click", () => {
    expression = result;
    updateDisplay();
  });
  historyList.prepend(item);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function memoryAction(action) {
  if (action === "memory-clear") {
    memory = 0;
  } else if (action === "memory-recall") {
    appendValue(formatNumber(memory));
  } else if (action === "memory-add") {
    const current = evaluateExpression(expression || String(lastAnswer || 0));
    memory += current;
  } else if (action === "memory-subtract") {
    const current = evaluateExpression(expression || String(lastAnswer || 0));
    memory -= current;
  }

  updateMemoryStatus();
}

function makeReciprocal() {
  expression = expression ? `1/(${expression})` : "1/";
  updateDisplay();
}

class Parser {
  constructor(source) {
    this.source = source.replace(/\s+/g, "").toLowerCase();
    this.index = 0;
  }

  parse() {
    const value = this.parseExpression();
    if (this.index < this.source.length) {
      throw new Error("Invalid expression");
    }
    return value;
  }

  parseExpression() {
    let value = this.parseTerm();

    while (this.match("+") || this.match("-")) {
      const operator = this.previous();
      const right = this.parseTerm();
      value = operator === "+" ? value + right : value - right;
    }

    return value;
  }

  parseTerm() {
    let value = this.parsePower();

    while (this.match("*") || this.match("/")) {
      const operator = this.previous();
      const right = this.parsePower();
      value = operator === "*" ? value * right : value / right;
    }

    return value;
  }

  parsePower() {
    let value = this.parseUnary();

    if (this.match("^")) {
      value = Math.pow(value, this.parsePower());
    }

    return value;
  }

  parseUnary() {
    if (this.match("+")) {
      return this.parseUnary();
    }

    if (this.match("-")) {
      return -this.parseUnary();
    }

    return this.parsePostfix();
  }

  parsePostfix() {
    let value = this.parsePrimary();

    while (this.match("!") || this.match("%")) {
      const operator = this.previous();
      value = operator === "!" ? factorial(value) : value / 100;
    }

    return value;
  }

  parsePrimary() {
    if (this.match("(")) {
      const value = this.parseExpression();
      this.consume(")", "Missing closing parenthesis");
      return value;
    }

    if (this.isDigit(this.peek()) || this.peek() === ".") {
      return this.parseNumber();
    }

    if (this.isLetter(this.peek())) {
      return this.parseIdentifier();
    }

    throw new Error("Invalid expression");
  }

  parseNumber() {
    const start = this.index;

    while (this.isDigit(this.peek())) {
      this.index += 1;
    }

    if (this.peek() === ".") {
      this.index += 1;
      while (this.isDigit(this.peek())) {
        this.index += 1;
      }
    }

    if (this.peek() === "e" && /[0-9.]/.test(this.source[this.index - 1])) {
      const exponentStart = this.index;
      this.index += 1;
      if (this.peek() === "+" || this.peek() === "-") {
        this.index += 1;
      }
      if (!this.isDigit(this.peek())) {
        this.index = exponentStart;
      } else {
        while (this.isDigit(this.peek())) {
          this.index += 1;
        }
      }
    }

    const raw = this.source.slice(start, this.index);
    const value = Number(raw);
    if (Number.isNaN(value)) {
      throw new Error("Invalid number");
    }
    return value;
  }

  parseIdentifier() {
    const start = this.index;
    while (this.isLetter(this.peek())) {
      this.index += 1;
    }

    const name = this.source.slice(start, this.index);

    if (name === "pi") {
      return Math.PI;
    }

    if (name === "e") {
      return Math.E;
    }

    if (name === "ans") {
      return lastAnswer;
    }

    if (!unaryFunctions[name]) {
      throw new Error(`Unknown function: ${name}`);
    }

    this.consume("(", "Function needs parentheses");
    const value = this.parseExpression();
    this.consume(")", "Missing closing parenthesis");
    return unaryFunctions[name](value);
  }

  match(token) {
    if (this.source[this.index] !== token) {
      return false;
    }
    this.index += 1;
    return true;
  }

  consume(token, message) {
    if (!this.match(token)) {
      throw new Error(message);
    }
  }

  previous() {
    return this.source[this.index - 1];
  }

  peek() {
    return this.source[this.index] || "";
  }

  isDigit(value) {
    return value >= "0" && value <= "9";
  }

  isLetter(value) {
    return value >= "a" && value <= "z";
  }
}

function factorial(value) {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error("Factorial needs a whole number");
  }

  if (value > 170) {
    throw new Error("Number is too large");
  }

  let result = 1;
  for (let i = 2; i <= value; i += 1) {
    result *= i;
  }
  return result;
}

function evaluateExpression(value) {
  return new Parser(value).parse();
}

document.querySelector(".keypad").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) {
    return;
  }

  const insert = button.dataset.insert;
  const action = button.dataset.action;

  if (insert) {
    appendValue(insert);
  } else if (action === "clear") {
    clearAll();
  } else if (action === "backspace") {
    backspace();
  } else if (action === "equals") {
    calculate();
  } else if (action === "toggle-sign") {
    toggleSign();
  } else if (action === "ans") {
    appendValue("ans");
  } else if (action === "reciprocal") {
    makeReciprocal();
  }
});

document.querySelector(".memory-row").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (button?.dataset.action) {
    try {
      memoryAction(button.dataset.action);
    } catch (error) {
      resultEl.textContent = error.message || "Invalid memory action";
    }
  }
});

angleModeButton.addEventListener("click", () => {
  angleMode = angleMode === "DEG" ? "RAD" : "DEG";
  angleModeButton.textContent = angleMode;
  updateDisplay();
});

document.getElementById("clearHistory").addEventListener("click", () => {
  historyList.innerHTML = "";
});

document.addEventListener("keydown", (event) => {
  const allowed = "0123456789.+-*/^()%!,";

  if (allowed.includes(event.key)) {
    appendValue(event.key);
    event.preventDefault();
  } else if (event.key === "Enter" || event.key === "=") {
    calculate();
    event.preventDefault();
  } else if (event.key === "Backspace") {
    backspace();
    event.preventDefault();
  } else if (event.key === "Escape") {
    clearAll();
    event.preventDefault();
  }
});

updateDisplay();
updateMemoryStatus();
