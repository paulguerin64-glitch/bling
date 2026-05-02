import { formatRoll } from './scoring.js';

/**
 * Gère l'affichage du HUD : tableau de score, jauge de puissance, messages.
 */
export class UI {
  constructor() {
    this.scoreboard = document.getElementById('score-table');
    this.framesHeader = document.getElementById('frames-header');
    this.rollsRow = document.getElementById('rolls-row');
    this.totalsRow = document.getElementById('totals-row');
    this.currentFrameEl = document.getElementById('current-frame');
    this.currentRollEl = document.getElementById('current-roll');
    this.totalScoreEl = document.getElementById('total-score');
    this.powerBar = document.getElementById('power-bar');
    this.powerValue = document.getElementById('power-value');
    this.spinMarker = document.getElementById('spin-marker');
    this.aimAngleEl = document.getElementById('aim-angle');
    this.spinValueEl = document.getElementById('spin-value');
    this.gameMessage = document.getElementById('game-message');
    this.phaseIndicator = document.getElementById('phase-indicator');

    this._buildScoreTable();
  }

  _buildScoreTable() {
    // Entêtes
    this.framesHeader.innerHTML = '';
    for (let i = 1; i <= 10; i++) {
      const th = document.createElement('th');
      th.textContent = i.toString();
      if (i === 10) th.className = 'last-frame';
      this.framesHeader.appendChild(th);
    }

    // Lancer cells
    this.rollsRow.innerHTML = '';
    this.totalsRow.innerHTML = '';
    for (let i = 0; i < 10; i++) {
      const tdRolls = document.createElement('td');
      tdRolls.dataset.frame = i;
      tdRolls.innerHTML = '<div class="roll-cells"></div>';
      if (i === 9) tdRolls.classList.add('last-frame');
      this.rollsRow.appendChild(tdRolls);

      const tdTotal = document.createElement('td');
      tdTotal.dataset.frame = i;
      tdTotal.textContent = '';
      if (i === 9) tdTotal.classList.add('last-frame');
      this.totalsRow.appendChild(tdTotal);
    }
  }

  /**
   * Met à jour le tableau de score
   */
  updateScoreboard(scoreState) {
    const frames = scoreState.frames;
    for (let i = 0; i < 10; i++) {
      const f = frames[i];
      const rollsCell = this.rollsRow.children[i].querySelector('.roll-cells');
      rollsCell.innerHTML = '';
      const numRolls = i === 9 ? 3 : 2;
      for (let j = 0; j < numRolls; j++) {
        const span = document.createElement('span');
        span.className = 'roll-cell';
        span.textContent = formatRoll(f.rolls, j, i);
        rollsCell.appendChild(span);
      }

      const totalCell = this.totalsRow.children[i];
      totalCell.textContent = f.total !== null ? f.total : '';

      // Highlight frame courante
      this.rollsRow.children[i].classList.toggle('active', i === scoreState.currentFrame && !scoreState.gameOver);
    }

    this.currentFrameEl.textContent = Math.min(scoreState.currentFrame + 1, 10);
    this.currentRollEl.textContent = scoreState.currentRoll + 1;
    this.totalScoreEl.textContent = scoreState.total;
  }

  updatePower(value) {
    const pct = Math.round(value * 100);
    this.powerBar.style.height = pct + '%';
    this.powerValue.textContent = pct + '%';
  }

  updateSpin(spin) {
    // -1..1 → 0..100%
    const pct = (spin + 1) * 50;
    this.spinMarker.style.left = pct + '%';
    this.spinValueEl.textContent = (spin > 0 ? '+' : '') + spin.toFixed(2);
  }

  updateAim(angleRad) {
    const deg = (angleRad * 180 / Math.PI);
    this.aimAngleEl.textContent = deg.toFixed(1) + '°';
  }

  showMessage(text, type = 'strike', duration = 1500) {
    this.gameMessage.textContent = text;
    this.gameMessage.className = type;
    this.gameMessage.classList.remove('hidden');
    // Re-trigger animation
    this.gameMessage.style.animation = 'none';
    void this.gameMessage.offsetWidth;
    this.gameMessage.style.animation = '';

    clearTimeout(this._msgTimer);
    this._msgTimer = setTimeout(() => {
      this.gameMessage.classList.add('hidden');
    }, duration);
  }

  showPhase(text) {
    if (!text) {
      this.phaseIndicator.classList.add('hidden');
      return;
    }
    this.phaseIndicator.textContent = text;
    this.phaseIndicator.classList.remove('hidden');
  }

  hideLoader() {
    const loader = document.getElementById('loader');
    loader.classList.add('fade');
    setTimeout(() => loader.classList.add('hidden'), 600);
    document.getElementById('hud').classList.remove('hidden');
  }

  setLoaderText(text) {
    document.getElementById('loader-text').textContent = text;
  }
}
