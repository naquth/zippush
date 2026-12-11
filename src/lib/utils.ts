import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

/** Gabungkan nama kelas kondisional lalu selesaikan bentrok utilitas Tailwind. */
export const cn = (...parts: ClassValue[]): string => twMerge(clsx(parts))
