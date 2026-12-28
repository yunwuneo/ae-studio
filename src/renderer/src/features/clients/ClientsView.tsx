import React, { useState } from 'react'
import type { ClientProfile } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { notifyError } from '../library/capture'
import { ClientDetailWorkspace } from './ClientDetailWorkspace'
import { ClientsDirectory } from './ClientsDirectory'
import { NewClientModal } from './NewClientModal'

export const ClientsView: React.FC = () => {
  const { clients, selectedClientId, openClient, saveClient } = useWorkspaceStore()
  const [newModalOpen, setNewModalOpen] = useState(false)

  const activeClient = selectedClientId
    ? clients.find((c) => c.id === selectedClientId) || null
    : null

  const handleCreateClient = async (fresh: ClientProfile): Promise<void> => {
    try {
      const saved = await saveClient(fresh)
      setNewModalOpen(false)
      openClient(saved.id)
    } catch (error) {
      notifyError(error, '无法创建客户档案')
    }
  }

  return (
    <>
      {activeClient ? (
        <ClientDetailWorkspace
          key={activeClient.id}
          client={activeClient}
          onBack={() => openClient(null)}
          onSwitchClient={(id) => openClient(id)}
        />
      ) : (
        <ClientsDirectory
          onOpenNewClient={() => setNewModalOpen(true)}
          onSelectClient={(id) => openClient(id)}
        />
      )}

      {newModalOpen && (
        <NewClientModal
          onClose={() => setNewModalOpen(false)}
          onCreate={handleCreateClient}
        />
      )}
    </>
  )
}
