import { parseSnapshot } from './backups'

const header = new TextEncoder().encode('LUMI1')

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>) {
    const material = await crypto.subtle.importKey(
        'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']
    )
    return crypto.subtle.deriveKey(
        { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt },
        material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
    )
}

export async function encryptBackup(data: string, password: string) {
    const salt = crypto.getRandomValues(new Uint8Array(16))
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const key = await deriveKey(password, salt)
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(data))
    return new Blob([header, salt, iv, encrypted], { type: 'application/octet-stream' })
}

export async function decryptBackup(file: Blob, password: string) {
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (!header.every((byte, index) => byte === bytes[index])) throw new Error('Unknown format')
    const key = await deriveKey(password, bytes.slice(5, 21))
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(21, 33) }, key, bytes.slice(33))
    return parseSnapshot(new TextDecoder().decode(data))
}
