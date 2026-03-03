import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useUser } from "./UserContext";
import { ApiError } from "../lib/apiClient";

const StaffContext = createContext(null);

export function StaffProvider({ children }) {
  const { apiCall, activeSalonId } = useUser();
  const [allStaff, setAllStaff] = useState([]);
  const [loading, setLoading] = useState(false);

  const [filterStatus, setFilterStatus] = useState("all"); // all, active, inactive
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const ctrl = new AbortController();
    if (activeSalonId) {
      fetchStaff({ signal: ctrl.signal });
    } else {
      setAllStaff([]);
    }
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSalonId]);

  const fetchStaff = async ({ signal } = {}) => {
    if (!activeSalonId) return;
    setLoading(true);
    try {
      const res = await apiCall("catalog/staff", { method: "GET", signal, dedupeKey: "GET:catalog/staff" });
      // Ignore aborted requests
      if (res?.aborted) return;
      const data = Array.isArray(res) ? res : (res?.data ?? []);
      setAllStaff(Array.isArray(data) ? data : []);
    } catch (e) {
      // Silently handle errors - database might not be set up yet
      // Don't show error toast for missing tables as it's a setup issue
      if (e instanceof ApiError && e.message && (e.message.includes('does not exist') || e.message.includes('Undefined table'))) {
        // Database not set up - silently fail, user will see empty list
        setAllStaff([]);
      }
      // Other errors will be handled by apiCall
    } finally {
      setLoading(false);
    }
  };

  const staff = useMemo(() => {
    return allStaff.filter((s) => {
      const matchesSearch = (s.name || "").toLowerCase().includes(searchQuery.toLowerCase());
      let matchesStatus = true;
      if (filterStatus === "active") matchesStatus = s.is_active === true;
      if (filterStatus === "inactive") matchesStatus = s.is_active === false;
      return matchesSearch && matchesStatus;
    });
  }, [allStaff, filterStatus, searchQuery]);

  const addStaff = async (payload) => {
    try {
      console.log('[StaffContext] Creating staff with payload:', payload);
      const response = await apiCall("catalog/staff", { method: "POST", body: payload });
      console.log('[StaffContext] API response:', response);
      
      // Handle response structure: backend returns { data: {...} }, apiCall extracts to {...}
      const member = response?.data ?? response;
      console.log('[StaffContext] Extracted staff member:', member);
      
      if (!member || !member.id) {
        console.error('[StaffContext] Invalid response structure:', response);
        return { success: false, message: "Invalid response from server" };
      }
      
      setAllStaff((prev) => [member, ...prev]);
      return { success: true, staff: member };
    } catch (e) {
      console.error('[StaffContext] Error creating staff:', e);
      if (e instanceof ApiError) {
        let message = e.message;
        // Check for database table errors and provide user-friendly message
        if (message.includes('does not exist') || message.includes('Undefined table')) {
          message = "Database setup incomplete. Please contact your administrator to run database migrations.";
        } else if (message.includes('SQLSTATE') || message.includes('SQL')) {
          message = "Database error occurred. Please try again or contact support.";
        }
        return { success: false, message, errors: e.errors || null };
      }
      return { success: false, message: e?.message || "Failed to add staff" };
    }
  };

  const updateStaff = async (id, payload) => {
    try {
      const updated = await apiCall(`catalog/staff/${id}`, { method: "PATCH", body: payload });
      const member = updated?.data ?? updated;
      setAllStaff((prev) => prev.map((s) => (s.id === id ? member : s)));
      return { success: true, staff: member };
    } catch (e) {
      if (e instanceof ApiError) return { success: false, message: e.message, errors: e.errors || null };
      return { success: false, message: e?.message || "Failed to update staff" };
    }
  };

  const toggleStaffActive = async (id, is_active) => updateStaff(id, { is_active });

  const deleteStaff = async (id) => {
    try {
      await apiCall(`catalog/staff/${id}`, { method: "DELETE" });
      setAllStaff((prev) => prev.filter((s) => s.id !== id));
      return { success: true };
    } catch (e) {
      console.error('[StaffContext] Error deleting staff:', e);
      if (e instanceof ApiError) {
        return { success: false, message: e.message };
      }
      return { success: false, message: e?.message || "Failed to delete staff" };
    }
  };

  return (
    <StaffContext.Provider
      value={{
        allStaff,
        staff,
        loading,
        filterStatus,
        setFilterStatus,
        searchQuery,
        setSearchQuery,
        fetchStaff,
        addStaff,
        updateStaff,
        toggleStaffActive,
        deleteStaff,
      }}
    >
      {children}
    </StaffContext.Provider>
  );
}

export function useStaff() {
  const ctx = useContext(StaffContext);
  if (!ctx) throw new Error("useStaff must be used within StaffProvider");
  return ctx;
}
