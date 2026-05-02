/**
 * Système de score officiel du bowling à 10 frames.
 *
 * Règles :
 *  - 10 frames. Chaque frame max 2 lancers (sauf 10ème).
 *  - Strike (X) : 10 quilles au 1er lancer → 10 + bonus des 2 lancers suivants
 *  - Spare (/)  : 10 quilles en 2 lancers → 10 + bonus du lancer suivant
 *  - Open       : somme des quilles abattues
 *  - 10ème frame : 3 lancers max si strike ou spare
 */

export class BowlingScore {
  constructor() {
    this.reset();
  }

  reset() {
    // frames[i].rolls = [n1, n2] ou [n1, n2, n3] pour la 10e
    this.frames = Array.from({ length: 10 }, () => ({ rolls: [], total: 0 }));
    this.currentFrame = 0;       // 0..9
    this.currentRoll = 0;        // 0..2 (0..2 pour la 10e)
    this.gameOver = false;
  }

  /**
   * Enregistre un lancer.
   * @param {number} pins quilles abattues à ce lancer (0..10)
   * @returns {{event: string, frameComplete: boolean, gameOver: boolean}}
   */
  addRoll(pins) {
    if (this.gameOver) return { event: 'over', frameComplete: false, gameOver: true };

    const f = this.frames[this.currentFrame];
    f.rolls.push(pins);

    let event = 'open';
    let frameComplete = false;

    const isLast = this.currentFrame === 9;

    if (!isLast) {
      // Frames 1-9
      if (this.currentRoll === 0) {
        if (pins === 10) {
          // Strike → frame complète
          event = 'strike';
          frameComplete = true;
        } else {
          this.currentRoll = 1;
        }
      } else {
        const total = f.rolls[0] + f.rolls[1];
        if (total === 10) event = 'spare';
        frameComplete = true;
      }
    } else {
      // 10ème frame : règles spéciales
      if (this.currentRoll === 0) {
        if (pins === 10) event = 'strike';
        this.currentRoll = 1;
      } else if (this.currentRoll === 1) {
        const sum = f.rolls[0] + f.rolls[1];
        if (f.rolls[0] === 10) {
          // Strike au 1er → 2 lancers bonus
          if (pins === 10) event = 'strike';
          this.currentRoll = 2;
        } else if (sum === 10) {
          // Spare → 1 lancer bonus
          event = 'spare';
          this.currentRoll = 2;
        } else {
          // Open → terminé
          frameComplete = true;
          this.gameOver = true;
        }
      } else {
        // 3ème lancer
        if (pins === 10) event = 'strike';
        else if (f.rolls[1] !== 10 && f.rolls[1] + pins === 10) event = 'spare';
        frameComplete = true;
        this.gameOver = true;
      }
    }

    if (frameComplete && !isLast) {
      this.currentFrame++;
      this.currentRoll = 0;
      if (this.currentFrame >= 10) {
        // Ne devrait pas arriver mais protection
        this.gameOver = true;
      }
    }

    this.recomputeTotals();

    return { event, frameComplete, gameOver: this.gameOver };
  }

  /**
   * Recalcule les totaux par frame en cumulant strikes/spares.
   */
  recomputeTotals() {
    let running = 0;
    const allRolls = [];
    // Convertit en flat list pour faciliter les calculs de bonus
    const frameStartIdx = [];
    for (let i = 0; i < 10; i++) {
      frameStartIdx.push(allRolls.length);
      allRolls.push(...this.frames[i].rolls);
    }

    for (let i = 0; i < 10; i++) {
      const start = frameStartIdx[i];
      const r = this.frames[i].rolls;
      let frameScore = 0;
      let valid = false;

      if (i < 9) {
        if (r[0] === 10) {
          // Strike : besoin de 2 lancers suivants
          if (allRolls[start + 1] !== undefined && allRolls[start + 2] !== undefined) {
            frameScore = 10 + allRolls[start + 1] + allRolls[start + 2];
            valid = true;
          }
        } else if (r.length === 2) {
          if (r[0] + r[1] === 10) {
            // Spare : besoin du 1 lancer suivant
            if (allRolls[start + 2] !== undefined) {
              frameScore = 10 + allRolls[start + 2];
              valid = true;
            }
          } else {
            frameScore = r[0] + r[1];
            valid = true;
          }
        }
      } else {
        // 10ème frame
        if (r.length === 3 || (r.length === 2 && r[0] + r[1] < 10)) {
          frameScore = r.reduce((a, b) => a + b, 0);
          valid = true;
        }
      }

      if (valid) {
        running += frameScore;
        this.frames[i].total = running;
      } else {
        this.frames[i].total = null;     // pas encore calculable
      }
    }
  }

  /**
   * Total final actuel
   */
  getTotal() {
    for (let i = 9; i >= 0; i--) {
      if (this.frames[i].total !== null) return this.frames[i].total;
    }
    return 0;
  }

  /**
   * Quilles à mettre en place pour le prochain lancer (10 ou ce qu'il reste)
   */
  pinsToSetup() {
    const f = this.frames[this.currentFrame];
    const isLast = this.currentFrame === 9;

    if (!isLast) {
      if (this.currentRoll === 0) return 10;
      // 2e lancer : il reste les quilles non abattues du 1er lancer
      return 10 - f.rolls[0];
    }

    // 10ème
    if (this.currentRoll === 0) return 10;
    if (this.currentRoll === 1) {
      if (f.rolls[0] === 10) return 10;          // strike → reset
      return 10 - f.rolls[0];
    }
    if (this.currentRoll === 2) {
      // 3ème lancer
      if (f.rolls[0] === 10 && f.rolls[1] === 10) return 10;
      if (f.rolls[0] === 10 && f.rolls[1] !== 10) return 10 - f.rolls[1];
      // spare au 1+2 → reset
      return 10;
    }
    return 10;
  }

  /**
   * Au début du 2e lancer d'une frame normale, faut-il garder les quilles non abattues ?
   */
  shouldKeepStandingPins() {
    const f = this.frames[this.currentFrame];
    if (this.currentFrame < 9) {
      return this.currentRoll === 1 && f.rolls[0] < 10;
    }
    // 10ème
    if (this.currentRoll === 1) return f.rolls[0] !== 10;
    if (this.currentRoll === 2) {
      // 3e lancer après strike+non-strike : on garde les quilles encore debout
      if (f.rolls[0] === 10 && f.rolls[1] !== 10) return true;
    }
    return false;
  }
}

/**
 * Formate l'affichage d'un lancer (X, /, -, ou nombre)
 */
export function formatRoll(rolls, idx, frameIdx) {
  const v = rolls[idx];
  if (v === undefined) return '';
  if (v === 0) return '-';

  // Strike au 1er lancer
  if (idx === 0 && v === 10) return 'X';

  // 10ème frame
  if (frameIdx === 9) {
    if (idx === 0 && v === 10) return 'X';
    if (idx === 1) {
      if (v === 10) return 'X';
      if (rolls[0] !== 10 && rolls[0] + v === 10) return '/';
      return v.toString();
    }
    if (idx === 2) {
      if (v === 10) return 'X';
      if (rolls[1] !== 10 && rolls[1] + v === 10) return '/';
      return v.toString();
    }
    return v.toString();
  }

  // Frames 1-9
  if (idx === 1 && rolls[0] + v === 10) return '/';
  return v.toString();
}
