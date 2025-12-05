import toast from "react-hot-toast";
export const notifySuccess = (msg) => toast.success(msg || "Done!");
export const notifyError   = (msg) => toast.error(msg || "Something went wrong");
export const notifyInfo    = (msg) => toast(msg || "Notice");
