import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useToast } from '../hooks/useToast';
import PageHeader from '../components/PageHeader';
import SupplierForm from '../components/SupplierForm';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';

const EditSupplier = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [supplier, setSupplier] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadSupplier = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/suppliers/${id}`);
      setSupplier(data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load supplier.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadSupplier();
  }, [loadSupplier]);

  const handleUpdate = async (payload) => {
    setSubmitting(true);
    try {
      const { data } = await api.put(`/suppliers/${id}`, payload);
      toast.success(`Updated "${data.data.companyName}"`);
      navigate(`/suppliers/${id}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading supplier..." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Edit Supplier"
        subtitle={supplier ? `Updating ${supplier.companyName}` : 'Modify supplier details'}
        actions={
          <Link to="/suppliers" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            Back to Suppliers
          </Link>
        }
      />

      {error ? (
        <ErrorBanner message={error} onRetry={loadSupplier} />
      ) : (
        <SupplierForm
          initialData={supplier}
          onSubmit={handleUpdate}
          submitting={submitting}
          submitLabel="Save Changes"
        />
      )}
    </div>
  );
};

export default EditSupplier;
