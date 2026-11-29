"use client"

import type { ReactNode } from "react"
import { motion } from "motion/react"
import { useState } from "react"

import { cardReveal, spring } from "@/lib/motion"
import { cn } from "@/lib/utils"

const MAX_ANGLE = 1.5
const anglePattern = [-1, 0.6, -0.4, 1, -0.6, 0.4] as const
const lifted = { rotate: 0, scale: 1.01, y: -2 }

type RestingTiltCardProps = {
  children: ReactNode
  index: number
  className?: string
}

export function RestingTiltCard({ children, index, className }: RestingTiltCardProps) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const upright = hovered || focused
  const rest = { rotate: (anglePattern[index % anglePattern.length] ?? 0) * MAX_ANGLE, scale: 1, y: 0 }

  return (
    <motion.div variants={cardReveal} className={cn("relative", upright && "z-10", className)}>
      <motion.div
        tabIndex={-1}
        initial={false}
        animate={upright ? lifted : rest}
        transition={spring.soft}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") {
            setHovered(true)
          }
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") {
            setHovered(false)
          }
        }}
        onFocus={() => setFocused(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setFocused(false)
          }
        }}
        className="h-full outline-none"
      >
        {children}
      </motion.div>
    </motion.div>
  )
}
