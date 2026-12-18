import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../hooks/useToast';
import PageHeader from '../components/PageHeader';
import SupplierForm from '../components/SupplierForm';

const AddSupplier = () => {
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();

  const handleCreate = async (payload) => {
    setSubmitting(true);
    try {
      const { data } = await api.post('/suppliers', payload);
      toast.success(`Supplier "${data.data.companyName}" added.`);
      navigate('/suppliers');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Add Supplier"
        subtitle="Register a new vendor or wholesale distributor"
        actions={
          <Link to="/suppliers" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            Back to Suppliers
          </Link>
        }
      />

      <SupplierForm onSubmit={handleCreate} submitting={submitting} submitLabel="Create Supplier" />
    </div>
  );
};

export default AddSupplier;
