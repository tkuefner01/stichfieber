/** E-75: release tag of this build, set by the Dockerfile; "lokal" outside a deployment. */
export const release: string = import.meta.env.VITE_RELEASE || "lokal";
