import type { Match, MatchMode } from '../game/Match'

export interface HudActions {
    start(mode: MatchMode): void
    rematch(): void
    mainMenu(): void
}

export class Hud {
    private readonly element: HTMLElement
    private readonly screen: HTMLElement
    private readonly title: HTMLElement
    private readonly message: HTMLElement
    private readonly playerOneScore: HTMLElement
    private readonly playerTwoScore: HTMLElement
    private readonly time: HTMLElement
    private readonly modeActions: HTMLElement
    private readonly gameOverActions: HTMLElement

    constructor(element: HTMLElement, screen: HTMLElement, actions: HudActions) {
        this.element = element
        this.screen = screen
        this.title = screen.querySelector<HTMLElement>('#screen-title')!
        this.message = screen.querySelector<HTMLElement>('#screen-message')!
        this.modeActions = screen.querySelector<HTMLElement>('#mode-actions')!
        this.gameOverActions = screen.querySelector<HTMLElement>('#gameover-actions')!
        this.playerOneScore = element.querySelector<HTMLElement>('#score-p1')!
        this.playerTwoScore = element.querySelector<HTMLElement>('#score-p2')!
        this.time = element.querySelector<HTMLElement>('#match-time')!

        screen.querySelector<HTMLButtonElement>('#solo')!.addEventListener('click', () => actions.start('Solo'))
        screen.querySelector<HTMLButtonElement>('#versus')!.addEventListener('click', () => actions.start('Local Versus'))
        screen.querySelector<HTMLButtonElement>('#rematch')!.addEventListener('click', actions.rematch)
        screen.querySelector<HTMLButtonElement>('#main-menu')!.addEventListener('click', actions.mainMenu)
    }

    render(match: Match): void {
        const seconds = Math.ceil(match.timeRemaining)
        this.playerOneScore.textContent = `P1  ${match.scores[0]}`
        this.playerTwoScore.textContent = `${match.mode === 'Solo' ? 'CPU' : 'P2'}  ${match.scores[1]}`
        this.time.textContent = `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`

        this.element.hidden = match.state === 'Menu' || match.state === 'Calibration'
        this.screen.hidden = match.state === 'Playing'
        this.modeActions.hidden = match.state !== 'Menu'
        this.gameOverActions.hidden = match.state !== 'GameOver'

        switch (match.state) {
            case 'Menu':
                this.title.textContent = 'Pulse Duel'
                this.message.textContent = 'Choose a mode. Stand in view to begin. Press D to toggle debug.'
                break
            case 'Calibration':
                this.title.textContent = 'Calibration'
                this.message.textContent = match.mode === 'Solo'
                    ? 'Stand in view to begin.'
                    : 'Both players must be visible to begin.'
                break
            case 'Countdown':
                this.title.textContent = 'Get Ready'
                this.message.textContent = `Starting in ${Math.max(1, Math.ceil(match.countdownRemaining))}`
                break
            case 'Playing':
                break
            case 'Paused':
                this.title.textContent = 'Paused'
                this.message.textContent = 'Tracking lost. Return to view to resume.'
                break
            case 'GameOver':
                this.title.textContent = match.winner === null
                    ? 'Draw'
                    : match.mode === 'Solo' && match.winner === 1
                        ? 'CPU Wins!'
                        : `Player ${match.winner + 1} Wins!`
                this.message.textContent = `Final score: ${match.scores[0]} – ${match.scores[1]}`
                break
        }
    }
}