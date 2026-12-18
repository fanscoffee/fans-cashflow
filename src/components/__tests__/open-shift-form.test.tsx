import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it, vi } from "vitest"
import { OpenShiftForm } from "../open-shift-form"

it("lets an administrator change the date and submit the selected shift", async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  const onDateChange = vi.fn()
  const { container } = render(<OpenShiftForm openingFund={30.5} hasOpenShift={false} dateStr="2026-10-04" userRole="ADMIN" onDateChange={onDateChange} onSubmit={onSubmit} />)

  const date = container.querySelector<HTMLInputElement>('input[type="date"]')!
  expect(date).toHaveValue("2026-10-04")
  fireEvent.change(date, { target: { value: "2026-10-05" } })
  expect(onDateChange).toHaveBeenCalledWith("2026-10-05")
  expect(screen.getByDisplayValue("30.50")).toHaveAttribute("readonly")

  await user.selectOptions(screen.getByRole("combobox"), "tarde")
  await user.click(screen.getByRole("button", { name: "Abrir Turno" }))
  expect(onSubmit).toHaveBeenCalledOnce()
  expect(onSubmit.mock.calls[0][0]).toEqual({ shift: "tarde" })
})

it("locks the date for employees and prevents opening a second shift", async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  render(<OpenShiftForm openingFund={0} hasOpenShift dateStr="2026-10-04" userRole="EMPLOYEE" onSubmit={onSubmit} />)
  expect(screen.getByDisplayValue("2026-10-04")).toHaveAttribute("readonly")
  const submit = screen.getByRole("button", { name: "Abrir Turno" })
  expect(submit).toBeDisabled()
  await user.click(submit)
  expect(onSubmit).not.toHaveBeenCalled()
})
