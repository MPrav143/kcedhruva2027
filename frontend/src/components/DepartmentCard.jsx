import SubcategoryCard from './SubcategoryCard';

// Re-export for backward compatibility
const DepartmentCard = (props) => {
    return <SubcategoryCard {...props} subcategory={props.subcategory || props.dept} />;
};

export default DepartmentCard;
