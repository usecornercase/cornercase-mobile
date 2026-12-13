export const TIP = "The menu has the recap, scheduled work, bots, the TODO list and your plan's usage."

export const firstMachine = (machines: readonly { demo: boolean }[]) => machines.every((machine) => machine.demo)

export class MenuTip {
  shown = $state(false)
  #offered = false

  offer(first: boolean) {
    if (first && !this.#offered) {
      this.#offered = true
      this.shown = true
    }
  }

  dismiss() {
    this.shown = false
  }

  see(onBoard: boolean) {
    if (!onBoard) {
      this.dismiss()
    }
  }
}
