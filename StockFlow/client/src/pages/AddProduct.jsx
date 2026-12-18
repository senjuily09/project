import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../hooks/useToast';
import PageHeader from '../components/PageHeader';
import ProductForm from '../components/ProductForm';

const AddProduct = () => {
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();

  const handleCreate = async (payload) => {
    setSubmitting(true);
    try {
      const { data } = await api.post('/products', payload);
      toast.success(`Product "${data.data.name}" added to inventory.`);
      navigate('/inventory');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Add New Product"
        subtitle="Register a new SKU with pricing, threshold, and supplier details"
        actions={
          <Link to="/inventory" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            Back to Inventory
          </Link>
        }
      />

      <ProductForm onSubmit={handleCreate} submitting={submitting} submitLabel="Create Product" />
    </div>
  );
};

export default AddProduct;
