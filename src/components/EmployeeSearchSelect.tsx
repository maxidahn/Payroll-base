import { useState, useMemo } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { Search, User, X } from 'lucide-react';

export interface EmployeeOption {
  id: string;
  nombre: string;
  apellido?: string | null;
  employee_number?: number | null;
  puesto?: string;
}

interface EmployeeSearchSelectProps {
  employees: EmployeeOption[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  disabled?: boolean;
  showAllOption?: boolean;
  allOptionLabel?: string;
  className?: string;
}

export const EmployeeSearchSelect = ({
  employees,
  value,
  onValueChange,
  placeholder = 'Buscar empleado...',
  label,
  disabled = false,
  showAllOption = false,
  allOptionLabel = 'Todos los empleados',
  className,
}: EmployeeSearchSelectProps) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isOpen, setIsOpen] = useState(false);

  const selectedEmployee = useMemo(() => {
    if (value === 'all') return null;
    return employees.find(emp => emp.id === value);
  }, [employees, value]);

  const filteredEmployees = useMemo(() => {
    if (!searchTerm) {
      return employees;
    }
    const term = searchTerm.toLowerCase();
    return employees.filter(emp => {
      const fullName = `${emp.nombre} ${emp.apellido || ''}`.toLowerCase();
      const numberStr = emp.employee_number?.toString() || '';
      return fullName.includes(term) || numberStr.includes(term);
    });
  }, [employees, searchTerm]);

  const handleSelect = (employeeId: string) => {
    onValueChange(employeeId);
    setSearchTerm('');
    setIsOpen(false);
  };

  const handleClear = () => {
    onValueChange('');
    setSearchTerm('');
  };

  const getDisplayText = () => {
    if (value === 'all') return allOptionLabel;
    if (selectedEmployee) {
      const number = selectedEmployee.employee_number ? `#${selectedEmployee.employee_number} - ` : '';
      return `${number}${selectedEmployee.nombre} ${selectedEmployee.apellido || ''}`.trim();
    }
    return '';
  };

  return (
    <div className={cn("space-y-2", className)}>
      {label && <Label>{label}</Label>}
      <div className="relative">
        <div
          className={cn(
            "flex h-10 w-full items-center justify-between rounded-lg border border-input bg-background px-3 py-2 text-sm ring-offset-background",
            "focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
            disabled && "cursor-not-allowed opacity-50"
          )}
        >
          {!isOpen && value ? (
            <div className="flex items-center justify-between w-full">
              <span className="truncate">{getDisplayText()}</span>
              {!disabled && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="ml-2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center w-full gap-2">
              <Search className="h-4 w-4 text-muted-foreground shrink-0" />
              <Input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onFocus={() => setIsOpen(true)}
                placeholder={placeholder}
                disabled={disabled}
                className="border-0 p-0 h-auto focus-visible:ring-0 focus-visible:ring-offset-0 admin-field"
              />
            </div>
          )}
        </div>

        {isOpen && !disabled && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setIsOpen(false)}
            />
            <div className="absolute z-50 mt-1 w-full rounded-lg border bg-popover text-popover-foreground shadow-elev-lg animate-in fade-in-0 zoom-in-95">
              <ScrollArea className="max-h-[280px]">
                {showAllOption && (
                  <div
                    className={cn(
                      "flex items-center gap-2 px-3 py-2.5 cursor-pointer hover:bg-accent transition-colors",
                      value === 'all' && "bg-accent"
                    )}
                    onClick={() => handleSelect('all')}
                  >
                    <User className="h-4 w-4 text-muted-foreground" />
                    <span>{allOptionLabel}</span>
                  </div>
                )}

                {filteredEmployees.length === 0 ? (
                  <div className="p-4 text-sm text-muted-foreground text-center">
                    No se encontraron empleados
                  </div>
                ) : (
                  filteredEmployees.map((emp) => (
                    <div
                      key={emp.id}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-accent transition-colors",
                        value === emp.id && "bg-accent"
                      )}
                      onClick={() => handleSelect(emp.id)}
                    >
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-muted shrink-0">
                        <User className="h-3.5 w-3.5 text-muted-foreground" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {emp.nombre} {emp.apellido || ''}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {emp.employee_number ? `#${emp.employee_number}` : ''}{emp.puesto ? ` · ${emp.puesto}` : ''}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </ScrollArea>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
