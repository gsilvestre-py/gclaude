export const LAST_GROUP_KEY = 'pelada:lastGroup'

/** Amount and Pix key of the lista de cobrança, per group, on this device. */
export const chargeKey = (groupId: string) => `pelada:cobranca:${groupId}`

/** The name this device used on a link da mesa, to skip the question next time. */
export const MESA_NAME_KEY = 'pelada:mesaName'
/** The last link da mesa this device joined, so "/" can bring a guest back to it. */
export const MESA_LAST_KEY = 'pelada:mesaLast'
