"use client"

import { useState } from "react"
import { AlertTriangle, LoaderCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type ConfirmActionDialogProps = {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  onOpenChange: (open: boolean) => void
  onConfirm: () => void | Promise<void>
}

export function ConfirmActionDialog({
  open,
  title,
  description,
  confirmLabel = "Delete",
  onOpenChange,
  onConfirm,
}: ConfirmActionDialogProps) {
  const [isConfirming, setIsConfirming] = useState(false)

  const confirm = async () => {
    if (isConfirming) return
    setIsConfirming(true)
    try {
      await onConfirm()
    } finally {
      setIsConfirming(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-2rem)] gap-0 rounded-2xl border-[#E3EBE5] bg-white p-5 text-[#102F25] shadow-[0_16px_50px_rgba(16,47,37,.18)] sm:max-w-md sm:p-6">
        <DialogHeader className="gap-3 text-left">
          <span aria-hidden="true" className="grid size-11 place-items-center rounded-xl bg-[#FFF0EE] text-[#A63F36]">
            <AlertTriangle className="size-5" />
          </span>
          <DialogTitle className="text-lg font-extrabold">{title}</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-[#687C73]">{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-5 flex-row justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="min-h-11 rounded-xl border-[#D9E5DC] bg-white font-semibold text-[#385448] hover:bg-white hover:text-[#385448]"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={isConfirming}
            onClick={() => void confirm()}
            className="min-h-11 rounded-xl bg-[#A63F36] font-bold text-white hover:bg-[#A63F36] hover:text-white"
          >
            {isConfirming && <LoaderCircle aria-hidden="true" className="mr-2 size-4 animate-spin" />}
            {isConfirming ? "Please wait" : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
