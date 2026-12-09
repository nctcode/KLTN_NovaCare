import { apiClient } from '@/lib/api-client';

export const afterHoursService = {
  async getCatalog(hospitalId: string, mode: 'SERVICE' | 'AFTER_HOURS' = 'AFTER_HOURS'): Promise<any[]> {
    const response = await apiClient.get<any>(
      `/clinic-rooms/catalog?hospitalId=${encodeURIComponent(hospitalId)}&mode=${mode}`
    );
    return response.data || [];
  },
};
