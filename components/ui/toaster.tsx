'use client'

import { useToast } from '@/hooks/use-toast'
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from '@/components/ui/toast'
import { CheckCircle2 } from 'lucide-react'

export function Toaster() {
  const { toasts } = useToast()

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, variant, ...props }) {
        return (
          <Toast
            key={id}
            {...props}
            variant={variant}
            className={variant === 'success'
              ? 'fixed left-1/2 top-1/2 z-[110] w-[calc(100vw-2rem)] max-w-[420px] -translate-x-1/2 -translate-y-1/2'
              : undefined}
          >
            {variant === 'success' && (
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-[#E2F4E8] text-[#08764F]">
                <CheckCircle2 className="size-6" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && <ToastDescription className="mt-1">{description}</ToastDescription>}
            </div>
            {action}
            <ToastClose />
          </Toast>
        )
      })}
      <ToastViewport />
    </ToastProvider>
  )
}
