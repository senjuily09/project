import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useToast } from '../hooks/useToast';
import PageHeader from '../components/PageHeader';
import ProductForm from '../components/ProductForm';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';

const EditProduct = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadProduct = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/products/${id}`);
      setProduct(data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load product details.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadProduct();
  }, [loadProduct]);

  const handleUpdate = async (payload) => {
    setSubmitting(true);
    try {
      const { data } = await api.put(`/products/${id}`, payload);
      toast.success(`Updated "${data.data.name}"`);
      navigate('/inventory');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading product..." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Edit Product"
        subtitle={product ? `Updating ${product.name} (${product.sku})` : 'Modify product attributes'}
        actions={
          <Link to="/inventory" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            Back to Inventory
          </Link>
        }
      />

      {error ? (
        <ErrorBanner message={error} onRetry={loadProduct} />
      ) : (
        <ProductForm
          initialData={product}
          onSubmit={handleUpdate}
          submitting={submitting}
          submitLabel="Save Changes"
        />
      )}
    </div>
  );
};

export default EditProduct;
