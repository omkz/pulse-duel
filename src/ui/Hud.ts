import type { Match, MatchMode } from '../game/Match'

export interface HudActions {
    start(mode: MatchMode): void
    rematch(): void
    mainMenu(): void
    toggleMute(): boolean
    isMuted(): boolean
}

export class Hud {
    private readonly element: HTMLElement
    private readonly screen: HTMLElement
    private readonly title: HTMLElement
    private readonly message: HTMLElement
    private readonly playerOneLabel: HTMLElement
    private readonly playerTwoLabel: HTMLElement
    private readonly playerOneScore: HTMLElement
    private readonly playerTwoScore: HTMLElement
    private readonly time: HTMLElement
    private readonly rallyPanel: HTMLElement
    private readonly rallyCounter: HTMLElement
    private readonly countdownDisplay: HTMLElement
    private readonly modeActions: HTMLElement
    private readonly gameOverActions: HTMLElement
    private readonly pauseActions: HTMLElement
    private readonly muteButton: HTMLButtonElement
    private readonly actions: HudActions
    private lastRally = -1
    private lastCountdown = ''

    constructor(element: HTMLElement, screen: HTMLElement, actions: HudActions) {
        this.element = element
        this.screen = screen
        this.actions = actions
        this.title = screen.querySelector<HTMLElement>('#screen-title')!
        this.message = screen.querySelector<HTMLElement>('#screen-message')!
        this.modeActions = screen.querySelector<HTMLElement>('#mode-actions')!
        this.gameOverActions = screen.querySelector<HTMLElement>('#gameover-actions')!
        this.pauseActions = screen.querySelector<HTMLElement>('#pause-actions')!
        this.countdownDisplay = screen.querySelector<HTMLElement>('#countdown-number')!
        this.playerOneScore = element.querySelector<HTMLElement>('#score-p1')!
        this.playerTwoScore = element.querySelector<HTMLElement>('#score-p2')!
        this.time = element.querySelector<HTMLElement>('#match-time')!
        this.playerOneLabel = element.querySelector<HTMLElement>('#label-p1')!
        this.playerTwoLabel = element.querySelector<HTMLElement>('#label-p2')!
        this.rallyPanel = element.querySelector<HTMLElement>('#rally-panel')!
        this.rallyCounter = element.querySelector<HTMLElement>('#rally-count')!
        this.muteButton = document.querySelector<HTMLButtonElement>('#mute-toggle')!

        screen.querySelector<HTMLButtonElement>('#solo')!.addEventListener('click', () => actions.start('Solo'))
        screen.querySelector<HTMLButtonElement>('#versus')!.addEventListener('click', () => actions.start('Local Versus'))
        screen.querySelector<HTMLButtonElement>('#rematch')!.addEventListener('click', actions.rematch)
        screen.querySelector<HTMLButtonElement>('#main-menu')!.addEventListener('click', actions.mainMenu)
        screen.querySelector<HTMLButtonElement>('#pause-menu')!.addEventListener('click', actions.mainMenu)
        this.muteButton.addEventListener('click', () => {
            actions.toggleMute()
            this.updateMuteButton(actions.isMuted())
        })
    }

    render(match: Match): void {
        const seconds = Math.ceil(match.timeRemaining)
        this.playerOneScore.textContent = match.scores[0].toString().padStart(2, '0')
        this.playerTwoScore.textContent = match.scores[1].toString().padStart(2, '0')
        this.playerOneLabel.textContent = 'PLAYER 01'
        this.playerTwoLabel.textContent = match.mode === 'Solo' ? 'CPU' : 'PLAYER 02'
        this.time.textContent = `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`
        this.time.classList.toggle('time-critical', seconds <= 10 && match.state === 'Playing')

        this.element.hidden = match.state === 'Menu' || match.state === 'Calibration'
        this.screen.hidden = match.state === 'Playing'
        this.modeActions.hidden = match.state !== 'Menu'
        this.gameOverActions.hidden = match.state !== 'GameOver'
        this.pauseActions.hidden = match.state !== 'Paused'
        this.rallyPanel.hidden = match.state !== 'Playing'
        this.countdownDisplay.hidden = match.state !== 'Countdown'
        this.screen.dataset.state = match.state.toLowerCase()
        this.screen.dataset.winner = match.state === 'GameOver'
            ? match.winner === null ? 'draw' : match.winner.toString()
            : ''
        this.updateMuteButton(this.actions.isMuted())

        const rally = match.rally.toString().padStart(2, '0')
        if (rally !== this.lastRally.toString().padStart(2, '0')) {
            this.lastRally = match.rally
            this.rallyCounter.textContent = rally
            this.rallyCounter.classList.remove('rally-pop')
            void this.rallyCounter.offsetWidth
            this.rallyCounter.classList.add('rally-pop')
        }

        switch (match.state) {
            case 'Menu':
                this.title.textContent = 'Pulse Duel'
                this.message.textContent = 'A real-time motion duel. Step into the arena and make your move. Press D for debug or M to mute.'
                break
            case 'Calibration':
                this.title.textContent = 'Arena calibration'
                this.message.textContent = match.mode === 'Solo'
                    ? 'Stand in view. The duel begins when your hands are tracked.'
                    : 'Both players: step into view to begin calibration.'
                break
            case 'Countdown':
                this.title.textContent = 'Get ready'
                this.message.textContent = 'The arena is syncing. Prepare to return the pulse.'
                this.updateCountdown(match.countdownRemaining)
                break
            case 'Playing':
                break
            case 'Paused':
                this.title.textContent = 'Signal interrupted'
                this.message.textContent = 'Return to camera view. Your match will resume with a fresh countdown.'
                break
            case 'GameOver':
                this.title.textContent = match.winner === null
                    ? 'Draw game'
                    : match.mode === 'Solo' && match.winner === 1
                        ? 'CPU takes the duel'
                        : `Player ${match.winner + 1} wins`
                this.message.textContent = `${match.scores[0].toString().padStart(2, '0')}  —  ${match.scores[1].toString().padStart(2, '0')}`
                break
        }
    }

    private updateCountdown(remaining: number): void {
        const value = Math.max(1, Math.ceil(remaining)).toString()
        if (value === this.lastCountdown) return
        this.lastCountdown = value
        this.countdownDisplay.textContent = value
        this.countdownDisplay.classList.remove('countdown-pop')
        void this.countdownDisplay.offsetWidth
        this.countdownDisplay.classList.add('countdown-pop')
    }

    private updateMuteButton(muted: boolean): void {
        this.muteButton.textContent = muted ? 'AUDIO OFF' : 'AUDIO ON'
        this.muteButton.setAttribute('aria-pressed', String(muted))
        this.muteButton.setAttribute('aria-label', muted ? 'Unmute audio' : 'Mute audio')
    }
}