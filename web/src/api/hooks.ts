import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, type ParamsCampana, type ParamsClientes } from './cliente'

export const useEstado = () => useQuery({ queryKey: ['estado'], queryFn: api.estado })

export const useClientes = (p: ParamsClientes = {}) =>
  useQuery({ queryKey: ['clientes', p], queryFn: () => api.clientes(p), placeholderData: keepPreviousData })

export const useCliente = (id: string | null) =>
  useQuery({ queryKey: ['cliente', id], queryFn: () => api.cliente(id!), enabled: !!id, retry: false })

export const useDestacados = () => useQuery({ queryKey: ['destacados'], queryFn: api.destacados })

export const useCampana = (p: ParamsCampana) =>
  useQuery({ queryKey: ['campana', p], queryFn: () => api.campana(p), placeholderData: keepPreviousData })

export const useListaCampana = (p: Pick<ParamsCampana, 'capacidad' | 'motivo'>) =>
  useQuery({ queryKey: ['campana-csv', p], queryFn: () => api.campanaCsv(p), placeholderData: keepPreviousData })

export const useGobernanza = () => useQuery({ queryKey: ['gobernanza'], queryFn: api.gobernanza })

export const useCarga = (jobId: string | null) =>
  useQuery({
    queryKey: ['carga', jobId],
    queryFn: () => api.carga(jobId!),
    enabled: !!jobId,
    refetchInterval: (q) => (q.state.data?.estado === 'PROCESANDO' || !q.state.data ? 500 : false),
  })
